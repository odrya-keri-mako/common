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
        dateToStr: (date) => {
          if (!util.isDate(date) || isNaN(date.getTime())) return '';
          const year = String(date.getFullYear()).padStart(4, '0');
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day   = String(date.getDate()).padStart(2, '0');
          return `${year}-${month}-${day}`;
        },
        strToDate: (str) => {

          if (!util.isString(str) ||
              !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;

          const [year, month, day] = str.split('-').map(Number);

          // Create date in local time
          const date = new Date(0);
          date.setFullYear(year, month - 1, day);
          date.setHours(0, 0, 0, 0);

          // Check date validity
          return util.dateToStr(date) === str ? date : null;
        },
    		isArray: checkedVar =>	util.getType(checkedVar) === 'array',
        isObject: checkedVar =>	util.getType(checkedVar) === 'object',
        isFunction: checkedVar =>	util.getType(checkedVar) === 'function',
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
        checkPath: (checkedVar) => {
          if (!util.isString(checkedVar) || !checkedVar.trim()) return './';
          checkedVar = checkedVar.trim()
                                .replace(/\\/g, '/')
                                .replace(/\/+/g, '/');
          if (checkedVar === '/') return '/';
          if (checkedVar === '.' || checkedVar === '..') return `${checkedVar}/`;
          if (!/^(\/|\.\.?\/)/.test(checkedVar))
            checkedVar = `./${checkedVar}`;

          const lastSegment = checkedVar.split('/').pop();
          const isFile = /^[^.].*\.[a-zA-Z0-9]+$/.test(lastSegment);
          if (isFile) return checkedVar.replace(/\/$/, '');
          return checkedVar.endsWith('/') ? checkedVar : `${checkedVar}/`;
        },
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

  // Form utilities
  .factory('formUtil', [
    () => {

      // Default ignored input types
      const ignoredTypes = [
        'hidden', 'submit', 'reset', 'button', 'image'
      ];

      // Get input, select and textarea elements in DOM order
      const getControls = (form) => {
        if (!form?.elements) return [];

        return Array.from(form.elements).filter(el =>
          ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName));
      };

      // Check whether a field can be focused
      const isAvailable = (el) => {
        if (!el || el.isConnected === false || el.disabled ||
            el.matches(':disabled') || ignoredTypes.includes(el.type) ||
            !el.getClientRects().length) return false;

        const visibility = window.getComputedStyle(el).visibility;
        return visibility !== 'hidden' && visibility !== 'collapse';
      };

      // Get visible and enabled fields
      const getFields = (form, extraIgnored = []) => {
        const extras = typeof extraIgnored === 'string'
          ? extraIgnored.split(/[,;]/).map(x => x.trim()).filter(Boolean)
          : Array.isArray(extraIgnored) ? extraIgnored : [];

        return getControls(form).filter(el =>
          isAvailable(el) && !extras.includes(el.type));
      };

      // Get fields by name, including hidden/disabled controls for reset
      const getNamedFields = (form, name) => {
        return getControls(form).filter(el => el.name === name);
      };

      // Get AngularJS model controller
      const getControl = (el) => {
        return el ? angular.element(el).controller('ngModel') || null : null;
      };

      // Get radio group (same name and form)
      const getRadioGroup = (el) => {
        return el.name && el.form
          ? getNamedFields(el.form, el.name).filter(x => x.type === 'radio')
          : [el];
      };

      // Check field empty state
      const isEmpty = (el) => {
        if (!el) return true;
        if (el.type === 'radio')
          return !getRadioGroup(el).some(x => x.checked);
        if (el.type === 'checkbox') return !el.checked;
        if (el.type === 'select-multiple') return !el.selectedOptions.length;
        return String(el.value ?? '').trim() === '';
      };

      // Check field invalid state (AngularJS or native validation)
      const isInvalid = (el) => {
        if (!el) return false;
        return !!(getControl(el)?.$invalid ||
                  el.classList.contains('ng-invalid') ||
                  el.classList.contains('input-invalid') ||
                  (el.validity && !el.validity.valid) ||
                  el.getAttribute('aria-invalid') === 'true');
      };

      // Check field touched state
      const isTouched = (el) => {
        if (!el) return false;
        const fields = el.type === 'radio' ? getRadioGroup(el) : [el];
        return fields.some(x => !!getControl(x)?.$touched);
      };

      // Touched state used only for validation display
      const uiTouched = new WeakSet();

      const markUiTouched = (el) => {
        const ctrl = getControl(el);
        if (ctrl) uiTouched.add(ctrl);
      };

      const isUiTouched = (el) => {
        if (!el) return false;
        const fields = el.type === 'radio' ? getRadioGroup(el) : [el];
        return fields.some(x => uiTouched.has(getControl(x)));
      };

      // Reset a single input controller
      const resetInputState = (ctrl) => {
        if (!ctrl) return;
        uiTouched.delete(ctrl);
        ctrl.$setPristine();
        ctrl.$setUntouched();
      };

      // Get language error key (does not translate the message)
      const getErrorKey = (el, ctrl = getControl(el)) => {
        if (!ctrl?.$invalid) return null;

        const key = el.dataset.langErrorKey || 'field_invalid';

        if (ctrl.$error.date || el.validity?.badInput) return key;
        if (ctrl.$error.required) return 'field_required';
        return key;
      };

      // Get first invalid AngularJS field (touched only by default)
      const getFirstInvalid = (form, touchedOnly = true,
                               touchedTest = isTouched) => {
        // Prefer visible fields, but do not hide validation errors
        // merely because a control cannot currently receive focus.
        const visible = getFields(form);
        const fields = [...visible, ...getControls(form).filter(el =>
          !visible.includes(el) && 
          !['submit', 'reset', 'button', 'image'].includes(el.type))];

        for (const el of fields) {
          if (!el.name) continue;

          const ctrl = getControl(el);
          if (!ctrl?.$invalid || (touchedOnly && !touchedTest(el))) continue;

          return { element: el, key: getErrorKey(el, ctrl) };
        }
        return null;
      };

      // Focus a specific field (optional scrolling)
      const focusElement = (el, scroll = true) => {
        if (!isAvailable(el)) return null;

        if (scroll) {
          el.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest'
          });
        }
        el.focus({ preventScroll: true });
        return el;
      };

      // Set focus: first invalid, first empty, or first field
      const setFocus = (form, extraIgnored = [], scroll = true) => {
        const fields = getFields(form, extraIgnored);
        const target = fields.find(isInvalid) ||
                       fields.find(isEmpty) || fields[0];
        return focusElement(target, scroll);
      };

      // Reset field validation display, including all same-name controls
      const resetFieldState = (form, name) => {
        // getNamedFields(form, name).forEach(el => {
        //   const ctrl = getControl(el);
        //   if (!ctrl) return;
        //   ctrl.$setPristine();
        //   ctrl.$setUntouched();
        // });
        getNamedFields(form, name).forEach(el =>
                resetInputState(getControl(el)));
      };

      // Reset form state (does not change model values)
      const resetFormState = (formCtrl, formElement = null) => {
        if (!formCtrl) return;
        getControls(formElement).forEach(el =>
            uiTouched.delete(getControl(el)));
        formCtrl.$setPristine();
        formCtrl.$setUntouched();
      };

      // Return form utilities
      return {
        getFields,
        canFocus: isAvailable,
        getNamedFields,
        getControl,
        isEmpty,
        isInvalid,
        isTouched,
        markUiTouched,
        isUiTouched,
        resetInputState,
        getErrorKey,
        getFirstInvalid,
        focusElement,
        setFocus,
        resetFieldState,
        resetFormState
      };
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

  // Language
  .factory('lang', [
    '$http',
    '$q',
    'util',
    ($http, $q, util) => {

      // Set language
      let lang = {
        id: null,
        index: -1,
        available: null,
        data: null
      };

      // Set default path for language files
      let langPath = './assets/i18n/';

      // Get bootstrap properties
      const bsProp = getBs();
      let initPromise = null;
      let requestId = 0;
      let pendingCss = null;

      // Initialize
      const init = (path = null) => {
        if (lang.id) return $q.when(lang);
        if (initPromise) return initPromise;

        // Set the path for language files
        if (util.isString(path))
          langPath = util.checkPath(path);

        // Get last language
        let langId = 'en';

        try {
          const savedId = util.localStorage('get', 'language');
          if (util.isString(savedId) && savedId.trim())
            langId = savedId.trim().toLowerCase();
        } catch (e) { console.warn(e); }

        // Load available languages
        initPromise = $http.get(`${langPath}available.json`)
        .then(response => check(response.data))
        .catch(e => {
          console.warn('Cannot load available languages!');
          return check();
        })
        .then(available => {
          lang.available = available;
          return set(langId);
        })
        .then(() => lang)
        .finally(() => {
          initPromise = null;
        });

        return initPromise;
      };

      // Check available languages
      const check = (arr) => {

        // Set default language
        const defaultLang = {
          id: "en",
          name: "english",
          local_name: "english",
          img: "gbr",
          valid: true
        };

        // Check available languages exist
        if (!util.isArray(arr) || !arr.length) 
          return [{ ...defaultLang }];

        // Set default item of available languages
        const defaultItem = {
          id: "",
          name: "",
          local_name: "",
          img: "",
          valid: true
        };

        // Get default item keys
        const allowedKeys = Object.keys(defaultItem);
        
        // Normalize available languages
        const result = arr.reduce((a, item) => {
          if (!util.isObject(item) || item.valid === false) return a;
          const id = util.isString(item.id) ? item.id.trim().toLowerCase() : '';
          if (!id || a.some(x => x.id === id)) return a;
          const normalized = Object.fromEntries(
            allowedKeys.map((key) => [
              key,
              item[key] !== undefined ? item[key] : defaultItem[key]
            ])
          );
          normalized.id = id;
          a.push(normalized);
          return a;
        }, []);

        // Check result
        if (!result.length) return [{ ...defaultLang }];

        // Return shorted by name
        return result.sort((a, b) => 
          String(a.name).localeCompare(String(b.name)));
      };

      // Prepare Bootstrap CSS without changing the active stylesheet
      const prepareBs = (dir) => {
        const active = bsProp.el;
        const unchanged = {
          promise: $q.when(),
          commit: () => {},
          cancel: () => {}
        };
        if (!active) return unchanged;

        const href = bsProp.path + 'bootstrap' +
                     (dir === 'rtl' ? '.rtl' : '') +
                     (bsProp.isMin ? '.min' : '') + '.css' + bsProp.suffix;
        if (active.getAttribute('href') === href) return unchanged;

        // The new stylesheet is loaded but is not applied yet.
        const deferred = $q.defer();
        const next = active.cloneNode(false);
        const media = active.getAttribute('media');
        const elementId = active.getAttribute('id');
        next.removeAttribute('id');
        next.setAttribute('media', 'not all');
        next.setAttribute('href', href);

        const onLoad = () => deferred.resolve();
        const onError = () => deferred.reject(new Error(`Cannot load CSS: ${href}`));
        const cleanup = () => {
          next.removeEventListener('load', onLoad);
          next.removeEventListener('error', onError);
        };
        next.addEventListener('load', onLoad);
        next.addEventListener('error', onError);
        active.after(next);

        return {
          promise: deferred.promise,
          commit: () => {
            cleanup();
            if (media === null) next.removeAttribute('media');
            else next.setAttribute('media', media);
            active.remove();
            if (elementId !== null) next.setAttribute('id', elementId);
            bsProp.el = next;
            bsProp.href = href;
          },
          cancel: () => {
            cleanup();
            next.remove();
            deferred.reject(new Error('CSS preparation cancelled'));
          }
        };
      };

      // Set language
      const set = (id) => {

        // Check initialization and language ID
        if (!util.isString(id) || !lang.available?.length)
          return $q.reject(
            new Error('Language is not initialized or invalid')
          );

        // Normalize language ID
        id = id.trim().toLowerCase();

        // Get language index
        let index = util.indexByKeyValue(lang.available, 'id', id);

        // Set default language if not found
        if (index === -1) {
          index = util.indexByKeyValue(lang.available, 'id', 'en');
          if (index === -1) index = 0;
          id = lang.available[index].id;
        }

        // Cancel previous CSS preparation
        const currentRequest = ++requestId;
        pendingCss?.cancel();
        pendingCss = null;

        // Get language direction
        const rtlLanguages = ['ar', 'he', 'fa', 'ur'];
        const dir = rtlLanguages.includes(id) ? 'rtl' : 'ltr';

        // Prepare Bootstrap CSS
        const css = prepareBs(dir);
        pendingCss = css;

        // Load dictionary
        const dictionary = $http.get(`${langPath}${id}.json`)
        .then(response => {
          return util.isObject(response.data)
            ? response.data : null;
        })
        .catch(() => {
          console.warn(`Cannot load language: ${id}!`);
          return null;
        });

        // When all loaded
        return $q.all([dictionary, css.promise])
        .then(([data]) => {

          // Ignore outdated requests
          if (currentRequest !== requestId) return;

          // Check language data
          if (!util.isObject(data)) {

            // Keep the previous language
            if (lang.id !== null) {
              css.cancel();
              pendingCss = null;
              return lang;
            }

            // Allow initialization without dictionary
            data = {};
          }

          // Activate Bootstrap CSS
          css.commit();
          pendingCss = null;

          // Set language properties
          lang.id = id;
          lang.index = index;
          lang.data = data;

          // Set document properties
          document.documentElement.lang = id;
          document.documentElement.dir = dir;

          if (util.isObjectHasKey(data, 'document_title'))
            document.title = data.document_title;

          // Save selected language
          try {
            util.localStorage('set', 'language', id);
          } catch (e) { console.warn(e); }

          return lang;
        })
        .catch(e => {

          // Ignore outdated requests
          if (currentRequest !== requestId) return;

          // Cancel CSS preparation
          css.cancel();
          pendingCss = null;

          throw e;
        });
      };

      // Get language
      const get = () => lang;

      // Get property
      const prop = (key) => util.isObjectHasKey(lang, key) ? lang[key] : null

      // Get name order rule
      const rule = () => {
        const eastOrder = ['hu', 'zh', 'ja', 'ko', 'vi', 'km'];
        if (eastOrder.includes(lang.id))
              return ["prefix", "last", "first", "middle", "postfix"];
        else  return ["prefix", "first", "middle", "last", "postfix"];
      };

      // Get bootstrap properties
      function getBs() {

        // Set bootstrap default
        const bsProp = {
          el: null,
          href: null,
          path: null,
          isMin: false,
          suffix: ''
        };

        // Get bootstrap css link properties
        const cssRegex = 
              /^(?<path>.*\/)?bootstrap(?<rtl>\.rtl)?(?<min>\.min)?\.css(?:\?.*)?$/i;

        // Serch included stylesheets
        for (const el of document.querySelectorAll('link[rel="stylesheet"][href]')) {
          const href = el.getAttribute('href');
          const match = href.match(cssRegex);

          // When found
          if (match) {
            bsProp.el      = el;
            bsProp.href    = href;
            bsProp.path    = match.groups.path || '';
            bsProp.isMin   = Boolean(match.groups.min);
            bsProp.suffix  = href.match(/\?.*$/)?.[0] || '';
            break;
          }
        }
        return bsProp;
      };

      // Return
      return {
        init,
        set,
        get,
        rule,
        prop
      };
    }
  ])

})(window, angular);