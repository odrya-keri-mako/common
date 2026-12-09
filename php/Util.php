<?php
declare(strict_types=1);

class Util {

  // Set result
  private static array $result = [
    "data"  => null,
    "error" => null
  ];

  // Check is error
  public static function isError(): bool {
    return self::$result["error"] !== null;
  }

  /**
   * Set error
   * 
   *  Kód   Megnevezés	            Mikor használjuk?
   *  400   Bad Request	            Hibás kérés vagy paraméter
   *  401   Unauthorized	          Nincs érvényes bejelentkezés
   *  403   Forbidden	              Nincs megfelelő jogosultság
   *  404   Not Found	              Nem található a keresett erőforrás
   *  405   Method Not Allowed	    Nem megfelelő HTTP-metódus
   *  409   Conflict	              Például már létező e-mail-cím
   *  422   Unprocessable Content	  Sikertelen adatvalidáció
   *  429   Too Many Requests	      Túl sok kérés
   *  500   Internal Server Error	  Általános szerveroldali hiba
   *  503   Service Unavailable	    A szolgáltatás átmenetileg nem elérhető
   */
  public static function setError(
    ?string $msg = null,
    mixed &$toBeNull=null,
    int $errorCode = 500,
    bool $isSetStatusCode = false 
  ): never {

    $toBeNull = null;

    self::$result["error"] =  $msg && trim($msg) !== '' ? 
                              trim($msg) : "Unknown error!";
    self::$result["error_code"] = $errorCode;
    if ($isSetStatusCode) http_response_code($errorCode);
    
    self::setResponse();
  }

  // Set response
  public static function setResponse(mixed $data = null): never {
    self::$result["data"] = $data;
    echo self::jsonEncode(self::$result);
    exit(self::isError() ? 1 : 0);
  }

  // JSON decode (convert json string to data)
  public static function jsonDecode(string $var): mixed {
    $result = json_decode($var, true, 512, JSON_THROW_ON_ERROR);
    return $result;
  }

  // JSON encode (convert data to json string)
  public static function jsonEncode(mixed $var): string {
    return json_encode($var,  JSON_UNESCAPED_UNICODE | 
                              JSON_UNESCAPED_SLASHES | 
                              JSON_THROW_ON_ERROR);
  }

  // Base64 decode
  public static function base64Decode(string $data): string {
    return base64_decode(str_pad($data, strlen($data) + 
                        (4 - strlen($data) % 4) % 4, '=', STR_PAD_RIGHT));
  }

  // Base64 encode
  public static function base64Encode(string $data): string {
    return base64_encode($data);
  }

  // Get arguments
  public static function getArgs(): mixed {
    $args = $_GET['data'] ?? $_POST['data'] ?? file_get_contents('php://input');
    $args = is_string($args) && ($args = trim($args)) !== '' ? $args : null;
    if (is_null($args)) return null;
    try {
      return self::jsonDecode($args);
    } catch (JsonException $e) {
      self::setError('Invalid JSON format!', errorCode: 400);
    }
  }

  // Merge two object/arrays
  public static function objMerge(?array $target = [], 
                                  ?array $source = [], 
                                  bool $existKeys = false): array {
    foreach ($source as $key => $value) {
      if (array_key_exists($key, $target)) {
        if (gettype($target[$key]) === gettype($value)) {
          $target[$key] = is_array($value) ? 
              self::objMerge($target[$key], $value, $existKeys) : $value;
        } elseif ($target[$key] === null) {
          $target[$key] = $value;
        }
      } elseif (!$existKeys) {
        $target[$key] = $value;
      }
    }
    return $target;
  }

  // Check if array is associative
  public static function isAssocArray(mixed $arr): bool {
    return is_array($arr) && !empty($arr) && array_keys($arr) !== range(0, count($arr) - 1);
  }

  // Convert array of associative arrays to simple array
  public static function arrayOfAssocArrayToArray(array $arr, 
                                                  mixed $fixValue = null): array {
    return  array_merge(...array_map(fn($item) => $fixValue === null ? 
            array_values($item) : [$fixValue, ...array_values($item)], $arr));
  }

  // Convert array of arrays to simple array
  public static function arrayOfArrayToArray(array $arr, 
                               mixed $fixValue = null): array {
    return  is_null($fixValue) ? 
            array_merge(...$arr) : 
            array_merge(...array_map(fn($item) => [$fixValue, ...$item], $arr));
  }

  // Inserts a fixed value before all elements of an array
  public static function prependToArray(array $arr, mixed $fixValue): array {
    return  array_reduce($arr, fn($a, $item) => 
            [...$a, $fixValue, $item], []);
  }

  // Require a same-origin AJAX POST for authentication endpoints
  public static function requireAuthRequest(): void {
    header('Cache-Control: no-store');
    header('Content-Type: application/json; charset=UTF-8');

    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
      header('Allow: POST');
      self::setError('Method not allowed!', 
                      errorCode: 405,
                      isSetStatusCode: true);
    }

    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest') {
      self::setError('Invalid request!', 
                      errorCode: 403,
                      isSetStatusCode: true);
    }
  }

  // Get project URL path
  public static function getProjectPath(): string {
    return rtrim(dirname($_SERVER['SCRIPT_NAME'], 2), '/') . '/';
  }

  // Create an ID from Hungarian characters to English with a separator
  public static function createIdFromHuToEn(string $str, string $sep='_', ?int $len=null): string {
      
    $str = trim($str);
    if ($str === '') return '';
    $str = mb_strtolower($str, 'UTF-8');

    static $conv = [
      'á' => 'a', 'é' => 'e', 'í' => 'i',
      'ó' => 'o', 'ö' => 'o', 'ő' => 'o',
      'ú' => 'u', 'ü' => 'u', 'ű' => 'u',
    ];

    $str    = strtr($str, $conv);
    $words  = preg_split('/\s+/u', $str, -1, PREG_SPLIT_NO_EMPTY);

    if (!is_null($len) && $len > 0)
      $words = array_slice($words, 0, $len);

    return implode($sep, $words);
  }
}