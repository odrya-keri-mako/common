<?php

declare(strict_types=1);

class Remember {

  // Fixed validity (30 days)
  private const LIFETIME = 30 * 24 * 60 * 60;
  private const SESSION_KEY = 'remember_token_id';

  // Project-specific cookie name
  private static function getCookieName(): string {
    return session_name() . 'REMEMBER';
  }

  // Read and validate cookie token
  private static function getToken(): ?string {
    $token = $_COOKIE[self::getCookieName()] ?? null;
    return is_string($token) &&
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

    $token = bin2hex(random_bytes(32));
    $hash = hash('sha256', $token);
    $expires = time() + self::LIFETIME;

    $result = $db->execute(
      'INSERT INTO `remember_tokens` (`user_id`, `token_hash`, `expires_at`)
       VALUES (?, ?, ?)',
      [$userId, $hash, gmdate('Y-m-d H:i:s', $expires)]
    );

    if (($result['affectedRows'] ?? 0) !== 1) return false;

    // Revoke the token if the cookie cannot be sent
    if (!self::setCookie($token, $expires)) {
      $db->execute('UPDATE `remember_tokens` SET `valid` = 0 WHERE `token_hash` = ?', $hash);
      return false;
    }

    $_SESSION[self::SESSION_KEY] = (int)$result['firstInsertId'];
    return true;
  }

  // Restore a missing session from a valid remember token
  public static function restore(Database $db, array $fields = []): bool {
    if (Auth::isLoggedIn()) return true;

    $token = self::getToken();
    if ($token === null) return false;

    $hash = hash('sha256', $token);

    // Only allow known user properties; each project selects its own columns
    $fields = array_diff(array_intersect(Auth::USER_KEYS, $fields), ['id', 'type']);
    $columns = '';
    foreach ($fields as $field) {
      $columns .= 'u.`' . $field . '`, ';
    }

    // Get current user data and remaining validity
    $result = $db->execute(
      'SELECT u.`id`, u.`type`, ' . $columns . 'r.`id` AS `token_id`,
              TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), r.`expires_at`) AS `remaining`
         FROM `remember_tokens` r
         JOIN `users` u ON u.`id` = r.`user_id`
        WHERE r.`token_hash` = ? AND r.`valid` = 1
          AND r.`expires_at` > UTC_TIMESTAMP() AND u.`valid` = 1
        LIMIT 1',
      $hash
    );

    if (!$result || (int)$result[0]['remaining'] <= 0) return false;
    $user = $result[0];

    // Rotate the token without extending the original expiration
    $newToken = bin2hex(random_bytes(32));
    $newHash = hash('sha256', $newToken);
    $expires = time() + (int)$user['remaining'];

    // Atomic compare-and-swap: only one request can redeem the old token
    $result = $db->execute(
      'UPDATE `remember_tokens` r
         JOIN `users` u ON u.`id` = r.`user_id`
          SET r.`token_hash` = ?
        WHERE r.`id` = ? AND r.`token_hash` = ? AND r.`valid` = 1
          AND r.`expires_at` > UTC_TIMESTAMP() AND u.`valid` = 1',
      [$newHash, $user['token_id'], $hash]
    );

    // Do not delete the cookie here: a concurrent request may have rotated it.
    if (($result['affectedRows'] ?? 0) !== 1) return false;

    if (!Auth::set($user) || !self::setCookie($newToken, $expires)) {
      Auth::logout();
      $db->execute('UPDATE `remember_tokens` SET `valid` = 0 WHERE `token_hash` = ?', $newHash);
      return false;
    }

    $_SESSION[self::SESSION_KEY] = (int)$user['token_id'];
    return true;
  }

  // Revoke the current browser's token (not other devices' tokens)
  public static function logout(?Database $db = null, bool $destroySession = false): bool {
    $token = self::getToken();
    $id = $_SESSION[self::SESSION_KEY] ?? null;
    $hasCookie = array_key_exists(self::getCookieName(), $_COOKIE);

    // Revoke before destroying the session, while its lock is still held.
    if ($token !== null || $id !== null) {
      $db ??= new Database();
      if ($id !== null) {
        $result = $db->execute(
          'UPDATE `remember_tokens` SET `valid` = 0 WHERE `id` = ? AND `valid` = 1',
          $id
        );
        if (!isset($result['affectedRows'])) return false;
      }
      if ($token !== null) {
        $result = $db->execute(
          'UPDATE `remember_tokens` SET `valid` = 0 WHERE `token_hash` = ? AND `valid` = 1',
          hash('sha256', $token)
        );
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
}
