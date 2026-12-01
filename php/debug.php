<?php
declare(strict_types=1);

// Allow debugging only from CLI 
// (command line execution)
if (PHP_SAPI !== 'cli') {
  http_response_code(403);
  exit('Forbidden!');
}

// Set file name to debug
$file = "me";

// Get project name
$project = basename(dirname(__DIR__));

// Simulate HTTP request
$_SERVER['SCRIPT_NAME'] = "/{$project}/php/{$file}.php";
$_SERVER['HTTP_X_REQUESTED_WITH'] = 'XMLHttpRequest';

switch($file) {

  // Login
  case "login":
    $_SERVER['REQUEST_METHOD'] = 'POST';
    $_POST['data'] = '{
      "email": "somebody@someone.com",
      "password": "1234Aa",
      "remember_me": false
    }';
    break;

  // Logout/Me
  case "logout":
  case "me":
    $_SERVER['REQUEST_METHOD'] = 'POST';
    define('DEBUG_SESSION_USER', [
      'id'       => 66,
      'type'     => 'U',
      'name'     => 'Somebody Someone',
      'img_name' => 'somebody_someone',
      'gender'   => 'M'
    ]);
    break;

  // Get
  case "get":
    $_SERVER['REQUEST_METHOD'] = 'GET';
    break;

  // Default
  default:
}

require_once("./{$file}.php");