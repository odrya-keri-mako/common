<?php

declare(strict_types=1);

class Auth {

  // Allowed session user properties (project-independent)
  public const USER_KEYS = [
    'id', 'type', 'img_name', 'gender',
    'name', 'prefix_name', 'first_name',
    'middle_name', 'last_name', 'postfix_name'
  ];

  // Login
  public static function set(array $user): bool {

    // Get required data
    $user = array_intersect_key($user, array_flip(self::USER_KEYS));

    // Check required data
    $id = $user['id'] ?? null;
    $type = $user['type'] ?? null;

    if ((!is_int($id) && !is_string($id)) ||
        filter_var($id, FILTER_VALIDATE_INT, [
          'options' => ['min_range' => 1]
        ]) === false ||
        !is_string($type) ||
        trim($type) === '') {
      self::logout();
      return false;
    }

    // Create new session identifier
    if (!session_regenerate_id(true))
      return false;

    // Convert and set
    $user['id']   = (int)$user['id'];
    $user['type'] =  mb_strtoupper(trim($user['type']), 'UTF-8');
    $_SESSION['user'] = $user;

    return true;
  }

  // Check the user is logged in?
  public static function isLoggedIn(): bool {
    return isset($_SESSION['user']);
  }

  // Get user properties
  public static function me(): ?array {
    return self::isLoggedIn()
      ? $_SESSION['user']
      : null;
  }

  // Get user one property
  public static function getProp(string $property): mixed {
    if (!self::isLoggedIn()) return null;
    return isset($_SESSION['user'][$property])
      ? $_SESSION['user'][$property]
      : null;
  }

  // Get user identifier
  public static function getId(): ?int {
    return self::getProp('id');
  }

  // Get user type
  public static function getType(): ?string {
    return self::getProp('type');
  }

  // Check user type
  public static function hasType(string $type): bool {
    return self::getType() === $type;
  }

  // Check user is administrator
  public static function isAdmin(): bool {
    return self::hasType('A');
  }

  // Get user name
  public static function getName(): string|array|null {
    if (!self::isLoggedIn()) return null;
    $result = [];
    $keys   = ['name','prefix_name','first_name',
               'middle_name','last_name','postfix_name'];
    foreach($keys as $key) {
      if (isset($_SESSION['user'][$key]))
        $result[$key] = $_SESSION['user'][$key];
    }
    if (!$result) return null;
    if (isset($result['name']) && count(array_keys($result)) === 1)
      return $result['name'];
    return $result;
  }

  // Logout
  public static function logout(): void {
    unset($_SESSION['user']);
    if (session_status() === PHP_SESSION_ACTIVE)
      session_regenerate_id(true);
  }

  // Destroy all session data and report success
  public static function destroySession(): bool {

    $_SESSION = [];

    if (session_status() !== PHP_SESSION_ACTIVE) return false;

    $ok = true;

    // Delete session cookie
    if (ini_get('session.use_cookies')) {
      $params = session_get_cookie_params();
      unset($params['lifetime']);
      $params['expires'] = time() - 3600;

      $ok = setcookie(session_name(), '', $params);
      unset($_COOKIE[session_name()]);
    }

    // Always attempt to destroy the server-side session
    $destroyed = session_destroy();
    return $ok && $destroyed;
  }
}
