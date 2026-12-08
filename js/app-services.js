;(function(window, angular) {

	'use strict';

  // Application services module
  angular.module('app.services', [])
  
  // Utilities
  .factory('util', [
    () => {

      // Set utilities
      const util = {
        getType: checkedVar => Object.prototype.toString.call(checkedVar)
                                               .slice(8, -1).toLowerCase(),
        isUndefined: checkedVar =>  util.getType(checkedVar) === 'undefined',
    		isNull: checkedVar => util.getType(checkedVar) === 'null',
    		isBoolean: checkedVar => 	util.getType(checkedVar) === 'boolean',
    		isNumber: checkedVar =>	util.getType(checkedVar) === 'number',
    		isInt: checkedVar => util.isNumber(checkedVar) && checkedVar % 1 === 0,
    		isFloat: checkedVar => util.isNumber(checkedVar) && checkedVar % 1 !== 0,
    		isVarNumber: checkedVar => util.isNumber(checkedVar) ||
    		                          (util.isString(checkedVar) && 
                                  !isNaN(Number(checkedVar))),
    		isString: checkedVar => 	util.getType(checkedVar) === 'string',
    		isDate: checkedVar =>	util.getType(checkedVar) === 'date',
    		isArray: checkedVar =>	util.getType(checkedVar) === 'array',
        isObject: checkedVar =>	util.getType(checkedVar) === 'object',
        isJson: checkedVar => {
					if (util.isString(checkedVar)) {
							try       {return !util.isUndefined(JSON.parse(checkedVar));} 
							catch (e) {return false;}	
					} else return false;
				},
        isObjectHasKey: (checkedVar, key) =>  util.isObject(checkedVar) && 
                                              Object.hasOwn(checkedVar, key),
        objectPick: (obj, keys) =>  util.isObject(obj) ?
                                      Object.fromEntries(
                                        Object.entries(obj).filter(
                                          ([key]) => keys.includes(key)
                                        )
                                      ) : {},
        indexByKeyValue: (a, k, v) => a.findIndex(o => o[k] === v),
        shuffle: (arr) => {
          const a = [...arr];
          for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
          }
          return a;
        },
        capitalize: (str, isLowerRest=true) => {
          if (!util.isString(str)) return '';
          str = str.trim();
          if (!str) return '';
          if (str.length === 1) return str.toLocaleUpperCase();
          const [first, ...rest] = str;
          const restStr = rest.join('');
          return first.toLocaleUpperCase() + 
                (isLowerRest ? restStr.toLocaleLowerCase() : restStr);
        },
        pageId: (key=null) => {
          const normalize = value => `${value}`
                                      .normalize('NFD')
                                      .replace(/\p{Diacritic}/gu, '')
                                      .replace(/^\/+|\/+$/g, '')
                                      .replace(/[^a-zA-Z0-9_]+/g, '_')
                                      .replace(/^_+|_+$/g, '');
          let result = normalize(`${location.hostname}${location.pathname}`);
          if (util.isString(key)) {
            key = normalize(key);
            if (key.length) result += `_${key}`
          };
          return result;
        },
        localStorage: (method, key, value=null) => {
          if (!util.isString(method) || 
              !(method = method.trim().toLowerCase()).length ||
              !['set','get','remove'].includes(method) ||
              (method === 'set' && util.isNull(value)) ||
              !util.isString(key) || 
              !(key = key.trim().toLowerCase()).length) return null;
          let result = null;
          key = util.pageId(key);
          switch(method) {
            case 'set':
              localStorage.setItem(key, JSON.stringify(value));
              break;
            case 'get':
              result = localStorage.getItem(key);
              if (!util.isNull(result) && 
                   util.isJson(result)) 
                result = JSON.parse(result);
              break;
            case 'remove':
              localStorage.removeItem(key);
              break;
          }
          return result;
        }
      };

      // Return utilities
      return util;
    }
  ])

  // User authorization
  .factory('auth', [
    '$http',
    'util',
    ($http, util) => {

      // Set user
      let user = null;

      // Set authorization
      const auth = {

        // Set
        set: (data) => {
          data = util.objectPick(data, [
            'id', 'type', 'img_name', 'gender',
            'name','prefix_name','first_name',
            'middle_name','last_name','postfix_name'
          ]);

          if (Number.isSafeInteger(data.id) &&
              data.id > 0 &&
              util.isString(data.type) &&
              data.type.trim().length > 0) {
            
            // Convert and set
            data.id   = Number.parseInt(data.id, 10);
            data.type = data.type.trim().toUpperCase();
            user = structuredClone(data);

            return true;
          }

          user = null;
          return false;
        },

        // Check the user is logged in?
        isLoggedIn: () => user !== null,

        // Get user properties
        me: () => user === null ? null : { ...user },

        // Get user one property
        getProp: (property) =>  auth.isLoggedIn() &&
                                util.isObjectHasKey(user, property) ? 
                                user[property] : null,
        
        // Get user identifier
        getId: () =>  auth.getProp('id'),

        // Get user type
        getType: () =>  auth.getProp('type'),
        
        // Check user type
        hasType: (type) => auth.getType() === type,

        // Check user is administrator
        isAdmin: () => auth.hasType('A'),

        // Get user name
        getName: () =>  {

          if (!auth.isLoggedIn()) return null;

          let result = {};
          const keys = ['name','prefix_name','first_name',
                        'middle_name','last_name','postfix_name'];
          keys.forEach(k => {
            if (util.isObjectHasKey(user, k) && user[k] != null)
              result[k] = user[k];
          });

          const resultKeys = Object.keys(result);
          if (!resultKeys.length) return null;

          if (util.isObjectHasKey(result, 'name') &&
              resultKeys.length === 1)
            return result.name;

          return result;
        },

        // Logout
        logout: () => {
          return $http.post('./php/logout.php', null, {
            headers: { 'X-Requested-With': 'XMLHttpRequest' }
          }).then(({ data }) => {
            if (!data || data.error !== null || data.data !== true)
              throw new Error(data?.error || 'A kijelentkezés sikertelen!');
            user = null;
            return true;
          });
        },

        // Restore
        restore: () => {
          return  $http.post('./php/me.php', null, {
                    headers: { 'X-Requested-With': 'XMLHttpRequest' }
                  })
                  .then(response => {
                    if (!response.data.error) {
                            auth.set(response.data.data);
                            return auth.me();
                    } else  throw new Error(response.data.error);
                  })
                  .catch(error => {
                    user = null;
                    throw error;
                  });
        },
      };

      // Return authorization
      return auth;
    }
  ])

})(window, angular);