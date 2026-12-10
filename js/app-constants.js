;(function(window, angular) {

	'use strict';

  // Application constants module
  angular.module('app.constants', [])

  // Regular expressions for validation
  .constant('REGEX', {
    email: /^[^\s@]+@(?:[^\s@]+\.)+[A-Za-z]{2,63}$/,
    phone: /^\+[1-9]\d{6,14}$/,
    password: /^(?=.*\p{Ll})(?=.*\p{Lu})(?=.*[0-9])(?=.*[\p{P}\p{S}])\S{8,50}$/u
  });

})(window, angular);