<?php

declare(strict_types=1);

class Remember {

  // Fixed validity (30 days)
  private const LIFETIME = 30 * 24 * 60 * 60;
  private const SESSION_KEY = 'remember_token_id';

  // Table properties
  private const TABLE = 'remember_tokens';
  private static ?WeakMap $checkedTables = null;

  // Get project-specific cookie name
  private static function getCookieName(): string {
    return session_name() . 'REMEMBER';
  }

  // Read and validate cookie token
  private static function getToken(): ?string {
    $token = $_COOKIE[self::getCookieName()] ?? null;
    return  is_string($token) &&
            preg_match('/\A[0-9a-f]{64}\z/', $token) === 1
            ? $token : null;
  }

  // Check whether a remember cookie is present
  public static function hasCookie(): bool {
    return self::getToken() !== null;
  }

  // Set or delete cookie, using the session cookie configuration
  private static function setCookie(string $token, int $expires): bool {
    $params = session_get_cookie_params();
    unset($params['lifetime']);
    $params['expires'] = $expires;
    return setcookie(self::getCookieName(), $token, $params);
  }

  // Create a new remember token after password verification
  // The caller must revoke any previous token before calling set().
  public static function set(Database $db, int $userId): bool {

    if ($userId <= 0) return false;

    self::ensureTable($db);

    $token    = bin2hex(random_bytes(32));
    $hash     = hash('sha256', $token);
    $expires  = time() + self::LIFETIME;

    $args = [
      "user_id" => $userId,
      "token_hash" => $hash,
      "expires_at" => gmdate('Y-m-d H:i:s', $expires)
    ];
    $query  = $db->preparateInsert('remember_tokens', $args);
    $result = $db->execute($query, $args);
    if (($result['affectedRows'] ?? 0) !== 1) return false;

    // Revoke the token if the cookie cannot be sent
    if (!self::setCookie($token, $expires)) {
      $query = "UPDATE `remember_tokens` 
                   SET `valid` = 0 
                 WHERE `token_hash` = ?";
      $db->execute($query, $hash);
      return false;
    }

    // Set session with last inserted id 
    $_SESSION[self::SESSION_KEY] = (int)$result['firstInsertId'];
    return true;
  }

  // Restore a missing session from a valid remember token
  public static function restore(Database $db, array $fields = []): bool {

    if (Auth::isLoggedIn()) return true;

    $token = self::getToken();
    if ($token === null) return false;

    self::ensureTable($db);

    $hash = hash('sha256', $token);

    // Only allow known user properties; each project selects its own columns
    $fields = array_diff(array_intersect(Auth::USER_KEYS, $fields), ['id', 'type']);
    $columns = '';
    foreach ($fields as $field) {
      $columns .= '`u`.`' . $field . '`, ';
    }

    // Get current user data and remaining validity
    $query ="SELECT `u`.`id`, 
                    `u`.`type`, 
                    {$columns} 
                    `r`.`id` AS `token_id`,
                    TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), `r`.`expires_at`) AS `remaining`
               FROM `remember_tokens` `r`
               JOIN `users` `u` 
                 ON `u`.`id` = `r`.`user_id` AND 
                    `u`.`valid` = 1
              WHERE `r`.`token_hash` = ? AND 
                    `r`.`valid` = 1 AND 
                    `r`.`expires_at` > UTC_TIMESTAMP() 
              LIMIT 1";
    $result = $db->execute($query, $hash);

    if (!$result || (int)$result[0]['remaining'] <= 0) return false;
    $user = $result[0];

    // Rotate the token without extending the original expiration
    $newToken = bin2hex(random_bytes(32));
    $newHash  = hash('sha256', $newToken);
    $expires  = time() + (int)$user['remaining'];

    // Atomic compare-and-swap: only one request can redeem the old token
    $query = "UPDATE `remember_tokens` `r`
                JOIN `users` `u` 
                  ON `u`.`id` = `r`.`user_id` AND 
                     `u`.`valid` = 1
                 SET `r`.`token_hash` = ?
               WHERE `r`.`id` = ? AND 
                     `r`.`token_hash` = ? AND 
                     `r`.`valid` = 1 AND 
                     `r`.`expires_at` > UTC_TIMESTAMP()";
    $result = $db->execute($query, [$newHash, $user['token_id'], $hash]);

    // Check result
    if (($result['affectedRows'] ?? 0) !== 1) return false;

    if (!Auth::set($user) || 
        !self::setCookie($newToken, $expires)) {
      Auth::logout();
      $query = "UPDATE `remember_tokens` 
                   SET `valid` = 0 
                 WHERE `token_hash` = ?";
      $db->execute($query, $newHash);
      return false;
    }

    // Set session with user token id
    $_SESSION[self::SESSION_KEY] = (int)$user['token_id'];
    return true;
  }

  // Revoke the current browser's token (not other devices' tokens)
  public static function logout(?Database $db=null, bool $destroySession=false): bool {

    $token = self::getToken();
    $id = $_SESSION[self::SESSION_KEY] ?? null;
    $hasCookie = array_key_exists(self::getCookieName(), $_COOKIE);

    // Revoke before destroying the session, while its lock is still held.
    if ($token !== null || $id !== null) {

      $db ??= new Database();

      self::ensureTable($db);
      
      if ($id !== null) {
        $query  = "UPDATE `remember_tokens` 
                      SET `valid` = 0 
                    WHERE `id` = ? AND 
                          `valid` = 1";
        $result = $db->execute($query, $id);
        if (!isset($result['affectedRows'])) return false;
      }
      if ($token !== null) {
        $query  = "UPDATE `remember_tokens` 
                      SET `valid` = 0 
                    WHERE `token_hash` = ? AND 
                          `valid` = 1";
        $result = $db->execute($query, hash('sha256', $token));
        if (!isset($result['affectedRows'])) return false;
      }
    }

    // An already-revoked or missing token is also a successful revocation.
    unset($_SESSION[self::SESSION_KEY]);

    // Delete remember cookie using the same path/domain as when it was set.
    $ok = (!$destroySession && !$hasCookie && $id === null) ||
          self::setCookie('', time() - 3600);
    unset($_COOKIE[self::getCookieName()]);

    if ($destroySession) {
      $destroyed = Auth::destroySession();
      $ok = $ok && $destroyed;
    }

    return $ok;
  }

  // Ensure remember tokens table exists and is valid
  private static function ensureTable(Database $db): void {

    // Initialize checked tables
    self::$checkedTables ??= new WeakMap();

    // Check if already validated
    if (isset(self::$checkedTables[$db]))
      return;

    // Create table if missing
    if (!$db->tableExists(self::TABLE))
      self::createTable($db);

    // Check table existence
    if (!$db->tableExists(self::TABLE))
      Util::setError("Unable to create table: " . self::TABLE);

    // Validate table structure
    self::checkColumns($db);
    self::checkIndexes($db);

    // Mark as validated
    self::$checkedTables[$db] = true;
  }

  // Create remember tokens table
  private static function createTable(Database $db): void {

    $query = "CREATE TABLE IF NOT EXISTS `remember_tokens` (
      `id`          INT NOT NULL AUTO_INCREMENT,
      `user_id`     INT NOT NULL,
      `token_hash`  CHAR(64) NOT NULL,
      `expires_at`  DATETIME NOT NULL,
      `valid`       TINYINT(1) NOT NULL DEFAULT 1,
      `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      `modified_at` DATETIME DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,

      PRIMARY KEY (`id`),
      UNIQUE KEY `token_hash` (`token_hash`)

    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_unicode_ci";

    if (!$db->execute($query))
      Util::setError("Unable to create table: " . self::TABLE);
  }

  // Check required table columns
  private static function checkColumns(Database $db): void {

    $columns = $db->getTableColumns(self::TABLE);

    // Required column types
    $required = [
      'id'          => 'int',
      'user_id'     => 'int',
      'token_hash'  => 'char',
      'expires_at'  => 'datetime',
      'valid'       => 'tinyint',
      'created_at'  => 'datetime',
      'modified_at' => 'datetime'
    ];

    // Check columns
    foreach ($required as $name => $type) {

      if (!isset($columns[$name]))
        Util::setError("Missing column: " .
                      self::TABLE . ".{$name}");

      if ($columns[$name]['type'] !== $type)
        Util::setError("Invalid column type: " .
                      self::TABLE . ".{$name}");

      $nullable = $name === 'modified_at' ? 'YES' : 'NO';

      if ($columns[$name]['nullable'] !== $nullable)
        Util::setError("Invalid column nullability: " .
                      self::TABLE . ".{$name}");

      if (str_contains(
            strtolower((string)$columns[$name]['extra']),
            'generated') &&
          str_contains(
            strtolower((string)$columns[$name]['extra']),
            'virtual'))
        Util::setError("Invalid generated column: " .
                      self::TABLE . ".{$name}");
    }

    // Check number of columns
    if (count($columns) !== count($required))
      Util::setError("Unexpected columns in " . self::TABLE);

    // Check auto increment
    if (!str_contains(
          strtolower((string)$columns['id']['extra']),
          'auto_increment'))
      Util::setError("Missing AUTO_INCREMENT: remember_tokens.id");

    // Check token hash length
    if ((int)$columns['token_hash']['length'] !== 64)
      Util::setError("Invalid length: remember_tokens.token_hash");

    // Check valid default value
    if (trim((string)$columns['valid']['default'], "'") !== '1')
      Util::setError("Invalid default: remember_tokens.valid");

    // Check creation timestamp
    if (!preg_match(
          '/^current_timestamp(?:\(\d*\))?$/i',
          (string)$columns['created_at']['default']))
      Util::setError("Invalid default: remember_tokens.created_at");

    // Check modification timestamp
    if (!str_contains(
          strtolower((string)$columns['modified_at']['extra']),
          'on update current_timestamp'))
      Util::setError("Invalid ON UPDATE: remember_tokens.modified_at");
  }

  // Check required table indexes
  private static function checkIndexes(Database $db): void {

    $indexes = $db->getTableIndexes(self::TABLE);

    // Check primary key
    $primary = $indexes['PRIMARY'] ?? [];

    if (array_column($primary, 'column') !== ['id'])
      Util::setError("Invalid PRIMARY KEY: " . self::TABLE);

    // Check unique token hash index
    foreach ($indexes as $index) {

      if (count($index) === 1 &&
          $index[0]['column'] === 'token_hash' &&
          (int)$index[0]['non_unique'] === 0 &&
          $index[0]['sub_part'] === null)
        return;
    }

    Util::setError("Missing UNIQUE index: remember_tokens.token_hash");
  }
}
