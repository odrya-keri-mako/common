<?php

declare(strict_types=1);

class Database {

  // Set properties
  private ?PDO $dbHandle = null;
  private array $conn = [];

  // Constructor
  public function __construct(?string $db = null) {

    // Set connection details
    $this->setConnection($db);

    // Connect to MySQL server
    $this->connect();
  }

  // Destructor
  public function __destruct() {
    $this->dbHandle = null;
  }

  // Set connection details
  private function setConnection(?string $db): void {

    // When configuration file exist, then get connection details
    $file = Env::searchForFile('db_config.ini', ['subFolder' => 'db']);
    $conn = $file ? parse_ini_file($file, true) : [];

    // Merge with default
    $this->conn = Util::objMerge([
      "host" => "localhost",
      "dbname" => "",
      "dbname_force" => "",
      "user" => "root",
      "pass" => ""
    ], $conn, true);

    // Set database name if exist
    if (is_string($this->conn["dbname_force"]) &&
        !empty(($this->conn["dbname_force"] = 
           trim($this->conn["dbname_force"])))) 
      $this->conn["dbname"] = $this->conn["dbname_force"];
    elseif ($db) $this->conn["dbname"] = $db;
  }

  // Connect to MySQL server
  private function connect(): void {

    if (version_compare(PHP_VERSION, '8.4.0', '>')) {
      $options = [
        Pdo\Mysql::ATTR_INIT_COMMAND       => "SET NAMES utf8mb4",
        Pdo\Mysql::ATTR_USE_BUFFERED_QUERY => false,
        PDO::ATTR_ERRMODE                  => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE       => PDO::FETCH_ASSOC,
        PDO::ATTR_ORACLE_NULLS             => PDO::NULL_EMPTY_STRING,
        PDO::ATTR_EMULATE_PREPARES         => false,
        PDO::ATTR_STRINGIFY_FETCHES        => false
      ];
    } else {
      $options = [
        PDO::MYSQL_ATTR_INIT_COMMAND       => "SET NAMES utf8mb4",
        PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => false,
        PDO::ATTR_ERRMODE                  => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE       => PDO::FETCH_ASSOC,
        PDO::ATTR_ORACLE_NULLS             => PDO::NULL_EMPTY_STRING,
        PDO::ATTR_EMULATE_PREPARES         => false,
        PDO::ATTR_STRINGIFY_FETCHES        => false
      ];
    }
    
    try {
      $dsn = "mysql:host={$this->conn['host']};dbname={$this->conn['dbname']};charset=utf8mb4";
      $this->dbHandle = new PDO(
        $dsn, 
        $this->conn['user'], 
        $this->conn['pass'],
        $options 
      );
      
    } catch (Exception $e) {
      Util::setError($e->getMessage());
    }
  }

  // Get query type
  private function getType(string $query, ?string $type = null): string {
    return strtoupper($type ?: strtok(trim(preg_replace('!\s+!', ' ', $query)), " "));
  }

  // Get database name
  public function getDbName(): string {
    return $this->conn['dbname'];
  }

  // Check table exists
  public function tableExists(string $tableName): bool {

    $query = "SELECT 1
                FROM `information_schema`.`TABLES`
               WHERE `TABLE_SCHEMA` = ? AND 
                     `TABLE_NAME` = ? AND 
                     `TABLE_TYPE` = 'BASE TABLE'
               LIMIT 1";
    $result = $this->execute($query, [$this->getDbName(), $tableName]);
    return !empty($result);
  }

  // Get table columns
  public function getTableColumns(string $tableName): array {

    $query = "SELECT `COLUMN_NAME` AS `name`,
                     `DATA_TYPE` AS `type`,
                     `COLUMN_TYPE` AS `column_type`,
                     `IS_NULLABLE` AS `nullable`,
                     `COLUMN_DEFAULT` AS `default`,
                     `CHARACTER_MAXIMUM_LENGTH` AS `length`,
                     `EXTRA` AS `extra`
                FROM `information_schema`.`COLUMNS`
               WHERE `TABLE_SCHEMA` = ? AND 
                     `TABLE_NAME` = ?
            ORDER BY `ORDINAL_POSITION`";

    $result = $this->execute($query, [$this->getDbName(), $tableName]);

    return array_column($result ?? [], null, 'name');
  }

  // Get table indexes
  public function getTableIndexes(string $tableName): array {

    $query = "SELECT `INDEX_NAME` AS `name`,
                     `COLUMN_NAME` AS `column`,
                     `NON_UNIQUE` AS `non_unique`,
                     `SEQ_IN_INDEX` AS `sequence`,
                     `SUB_PART` AS `sub_part`
                FROM `information_schema`.`STATISTICS`
               WHERE `TABLE_SCHEMA` = ? AND 
                     `TABLE_NAME` = ?
            ORDER BY `INDEX_NAME`, `SEQ_IN_INDEX`";

    $rows = $this->execute($query, [$this->getDbName(), $tableName]);

    $result = [];
    foreach ($rows ?? [] as $row)
      $result[$row['name']][] = $row;

    return $result;
  }

  // Preparate sql command INSERT
  public function preparateInsert(string $tblName, array $fields, 
                                int $count = 1): ?string {

    // Check parameters
    if (empty($tblName = trim($tblName)) || empty($fields)) return null;
    if (Util::isAssocArray($fields)) $fields = array_keys($fields);
    
    // Generate command 
    $query  = "(`" . implode('`,`', $fields) . "`)";
    $values = str_repeat('?,', count($fields) - 1) . '?';
    $values = " VALUES " . str_repeat("($values),", $count - 1) . "($values);";
    
    // Return result 
    return "INSERT INTO `$tblName` $query$values ";
  }

  // Preparate sql command UPDATE
  public function preparateUpdate(string $tblName, array $fields, 
                                  array|string|null $filter = null): ?string {

    // Check parameters
    if (empty($tblName = trim($tblName)) || empty($fields)) return null;
    if (Util::isAssocArray($fields)) $fields = array_keys($fields);
    if (is_string($filter)) $filter = explode(";", $filter);
    if (Util::isAssocArray($filter)) $filter = array_keys($filter);
    
    // Set filter, and result
    $filter = (array) $filter;
    $result = [];
    
    // Set par field, value
    foreach ($fields as $field) {
      if (!in_array($field, $filter, true)) {
        $result[] = "`$field` = :$field";
      }
    }
    
    // Return result 
    return "UPDATE `$tblName` SET " . implode(", ", $result) . " ";
  }

  // Execute
  public function execute(string $query, 
                          mixed $params = null, 
                          ?string $type = null): array|bool {

    // Check/Get query type
    $type = $this->getType($query, $type);

    // Check/Convert parameters
    if (!is_null($params)) {
      if (!is_array($params)) $params = [$params];
      if (str_contains($query, "?") && Util::isAssocArray($params))
        $params = array_values($params);
    }
    
    try {

      // Prepare statement for execution and returns a statement object
      $stmt = $this->dbHandle->prepare($query);

      // Executes a prepared statement
      $success = $stmt->execute($params);

      switch ($type) {

        case "SELECT":
        case "SHOW":
        case "DESCRIBE":
        case "DESC":
        case "EXPLAIN":

          // Return result
          return $stmt->fetchAll();

        case "INSERT":
        case "UPDATE":
        case "DELETE":

          // Get affected rows
          $result = ["affectedRows" => $stmt->rowCount()];

          // When query type is insert and successfully inserted data
          if ($type === "INSERT" && $result["affectedRows"] > 0) {

            // Get last inserted identifier (when autoincrement field exist)
            $lastId = $this->dbHandle->lastInsertId();

            // Check has value
            if ($lastId !== false && (int)$lastId > 0) {

              // Calculate first/last inserted identifier
              $result["firstInsertId"]  = (int)$lastId;
              $result["lastInsertId"]   = $result["affectedRows"] === 1
                                          ? (int)$lastId : null;
            }
          }

          // Return result
          return $result;

        default:

          // Return result
          return $success;
      }
    } catch (Exception $e) {
      $this->dbHandle = null;
      Util::setError($e->getMessage());
    }
  }
}