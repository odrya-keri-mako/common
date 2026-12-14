;(function(window, angular) {

	'use strict';

  // Application common module
  angular.module('app.common', [])

  /*******************************
   * CONSTANTS
   ******************************/

  // Regular expressions for validation
  .constant('REGEX', {
    email: /^[^\s@]+@(?:[^\s@]+\.)+[A-Za-z]{2,63}$/,
    phone: /^\+[1-9]\d{6,14}$/,
    password: /^(?=.*\p{Ll})(?=.*\p{Lu})(?=.*[0-9])(?=.*[\p{P}\p{S}])\S{8,50}$/u
  })



  /*******************************
   * SERVICES
   ******************************/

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



  /**
   * DIRECTIVES
   */

  // Remove focus warning when Bootstrap modal closes
  .directive('cmnBsHideModal', [
    () => {
      return {
        restrict: 'A',
        link: (scope, element) => {

          // Get modal
          const modal = element[0];

          // Hide modal
          const hideModal = () => {
            const activeElement = document.activeElement;
            if (activeElement instanceof HTMLElement &&
                modal.contains(activeElement)) {
              activeElement.blur();
            }
          };

          // Add listener 
          modal.addEventListener('hide.bs.modal', hideModal);

          // Cleanup
          scope.$on('$destroy', () => {
            modal.removeEventListener('hide.bs.modal', hideModal);
          });
        }
      };
    }
  ])

  // Common form handling
  .directive('cmnForm', [
    '$timeout',
    'formUtil',
    function($timeout, formUtil) {
      return {
        restrict: 'A',
        require: ['form', 'cmnForm'],

        // Each form gets its own controller (no isolated scope)
        controller: [
          function() {
            this.error = null;
          }
        ],

        link: (scope, element, attrs, controllers) => {

          // Get DOM element, AngularJS FormController and directive controller
          const [form, api] = controllers;
          const formElement = element[0];
          const modal = formElement.closest('.modal');

          // Read optional settings
          const autofocus = attrs.cmnFormAutofocus === '' ||
                            attrs.cmnFormAutofocus === 'true';
          const focusScroll = attrs.cmnFormFocusScroll === 'true';
          const delay = Math.max(0, Number(attrs.cmnFormFocusDelay) || 0);

          // Available control modes
          const modes = ['touched', 'submitted', 'always', 'never'];

          // Current control mode
          let mode = modes.includes(attrs.cmnFormErrorMode) ? 
                                    attrs.cmnFormErrorMode : 'touched';

          // Expose the form-specific API through the FormController
          form.cmn = api;

          // Get available control modes
          api.getModes = () => [...modes];

          // Get current control mode
          api.getMode = () => mode;

          // Set control mode
          api.setMode = (value) => {
            if (!modes.includes(value)) return false;

            mode = value;
            return true;
          };

          // Validate
          api.validate = () => {
            form.$commitViewValue();
            form.$setSubmitted();
            return form.$valid === true;
          };

          // Check the submit button is disabled
          api.isSubmitDisabled = () =>
            !!form.$pending ||
             (form.$invalid === true && mode !== 'submitted');

          // Focus first invalid, first empty or first available field
          api.focus = (scroll = true, extraIgnored = []) =>
            formUtil.setFocus(formElement, extraIgnored, scroll);

          // Focus a field by name
          api.focusField = (name, scroll = true) =>
            formUtil.focusElement(formUtil.getFields(formElement)
                                  .find(el => el.name === name), scroll);

          // Focus the field shown in the error message
          api.focusError = () => formUtil.focusElement(api.error?.element);

          // Check validation state (including radio groups)
          api.isFieldInvalid = (name) =>
            formUtil.getNamedFields(formElement, name).some(el =>
              !el.matches(':disabled') &&
              !!formUtil.getControl(el)?.$invalid && shouldShow(el));

          // Reset validation state without changing model values
          api.resetFieldState = (name) =>
            formUtil.resetFieldState(formElement, name);
          api.resetFormState = () => formUtil.resetFormState(form, formElement);

          // Decide when validation errors may be shown
          const shouldShow = (el) => {
            switch (mode) {
              case 'always':    return true;
              case 'never':     return false;
              case 'submitted': return form.$submitted;
              case 'touched':   return formUtil.isUiTouched(el);
              default:          return false;
            }
          };

          // Get first invalid field
          const getError = () => {
            if (mode === 'never') return null;
            if (mode === 'submitted' && !form.$submitted)
              return null;
            return formUtil.getFirstInvalid(
              formElement, mode === 'touched', formUtil.isUiTouched
            );
          };

          // Allow a new UI touched state only for internal clicks or TAB
          let leavingField = null;
          let intentTimer = null;

          const clearIntent = () => {
            leavingField = null;
            clearTimeout(intentTimer);
            intentTimer = null;
          };

          const rememberIntent = (allowed) => {
            clearIntent();
            const el = document.activeElement;
            if (!allowed || !formElement.contains(el) ||
                !formUtil.getControl(el)) return;

            leavingField = el;
            intentTimer = setTimeout(clearIntent, 0);
          };

          const onPointer = (event) => {
            rememberIntent(event.button === 0 &&
                           formElement.contains(event.target));
          };

          const onKey = (event) => {
            rememberIntent(event.key === 'Tab');
          };

          const onFocusOut = (event) => {
            if (event.target !== leavingField) return;
            clearIntent();

            formUtil.markUiTouched(event.target);
            scope.$evalAsync(angular.noop);
          };

          // Capture the interaction before the browser changes focus
          document.addEventListener('pointerdown', onPointer, true);
          document.addEventListener('mousedown', onPointer, true);
          document.addEventListener('click', onPointer, true);
          document.addEventListener('keydown', onKey, true);
          formElement.addEventListener('focusout', onFocusOut);

          // Watch the first error; compare only stable values
          const unwatch = scope.$watchCollection(
            () => {
              const error = getError();
              return error ? [error.element, error.key, error.element.name,
                              formUtil.canFocus(error.element)] : [];
            },
            ([element, key, name, canFocus]) => {
              api.error = element ? { element, key, name, canFocus } : null;
            }
          );

          // Manage the initial focus timer
          let focusTimer = null;
          const cancelFocus = () => {
            if (focusTimer) $timeout.cancel(focusTimer);
            focusTimer = null;
          };
          const scheduleFocus = () => {
            cancelFocus();
            focusTimer = $timeout(() => {
              focusTimer = null;
              api.focus(focusScroll);
            }, delay);
          };

          // Wait until a Bootstrap modal is shown before focusing its form
          const onShown = (event) => {
            if (event.target === modal) scheduleFocus();
          };
          const onHide = (event) => {
            if (event.target === modal) cancelFocus();
          };
          
          if (autofocus) {
            if (modal) {
              modal.addEventListener('shown.bs.modal', onShown);
              modal.addEventListener('hide.bs.modal', onHide);
              if (modal.classList.contains('show')) scheduleFocus();
            } else scheduleFocus();
          }

          // Cleanup when the form or its scope is destroyed
          let destroyed = false;
          const cleanup = () => {
            if (destroyed) return;
            destroyed = true;
            cancelFocus();
            clearIntent();
            document.removeEventListener('pointerdown', onPointer, true);
            document.removeEventListener('mousedown', onPointer, true);
            document.removeEventListener('click', onPointer, true);
            document.removeEventListener('keydown', onKey, true);
            formElement.removeEventListener('focusout', onFocusOut);
            unwatch();
            modal?.removeEventListener('shown.bs.modal', onShown);
            modal?.removeEventListener('hide.bs.modal', onHide);
            if (form.cmn === api) delete form.cmn;
            api.error = null;
            element.off('$destroy', cleanup);
            offDestroy();
          };
          const offDestroy = scope.$on('$destroy', cleanup);
          element.on('$destroy', cleanup);
        }
      };
    }
  ])

  // Common form error display
  .directive('cmnFormError', [
    () => ({
      restrict: 'E',
      require: '^^cmnForm',
      scope: {},
      template: `<div class="input-error-container d-flex m-0 p-0
                             align-items-center justify-content-between"
                      ng-class="{'invisible': !formUi.error}">
                   <div class="d-flex align-items-center pe-3">
                     <i class="fa-solid fa-triangle-exclamation
                               fa-xl me-3 text-danger"
                        aria-hidden="true"></i>
                     <p class="text-danger mb-0">
                       {{ $root.lang.data[formUi.error.name] }}:
                       {{ $root.lang.data[formUi.error.key] }}
                     </p>
                   </div>
                   <button type="button"
                           class="bg-transparent text-warning border-0
                                  p-0 m-0 cmn-form-error-jump"
                           tabindex="-1"
                           cmn-bs-lang-tooltip
                           data-bs-toggle="tooltip"
                           data-bs-placement="top"
                           data-bs-custom-class="custom-tooltip"
                           data-bs-title="{{ $root.lang.data['jump_to_element'] }}"
                           ng-attr-aria-label="{{ $root.lang.data['jump_to_element'] }}"
                           ng-class="{'invisible': !formUi.error.canFocus}"
                           ng-disabled="!formUi.error.canFocus"
                           ng-click="formUi.focusError()">
                     <i class="fa-solid fa-circle-arrow-up fa-xl"
                        aria-hidden="true"></i>
                   </button>
                 </div>`,
      link: (scope, element, attrs, formUi) => {
        // Use parent cmnForm controller
        scope.formUi = formUi;
      }
    })
  ])

  // Clear icon
  .directive('cmnFormClearIcon', [
    '$timeout',
    'formUtil',
    ($timeout, formUtil) => ({
      restrict: 'A',
      require: 'ngModel',
      scope: false,
      link: (scope, iElement, iAttrs, ngModel) => {

        // Get elements
        const input = iElement[0];
        const parentEl = iElement.parent();

        if (!parentEl.length) return;

        // Ignore unsupported input types
        if (['radio', 'checkbox', 'file'].includes(input.type))
          return;

        // Get icon position
        let insetInlineEnd = 35;
        const offset = Number(iAttrs.cmnFormClearIcon);

        if (iAttrs.cmnFormClearIcon?.trim() &&
            Number.isFinite(offset) && offset >= 0)
          insetInlineEnd = offset;

        // Create clear icon
        const icon = angular.element(
          `<i class="cmn-form-clear-icon fa-solid fa-x
                     fa-2xs text-primary position-absolute
                     cursor-pointer d-none"
              style="inset-inline-end:${insetInlineEnd}px;">
          </i>`
        );

        // Set parent position and append icon
        parentEl.addClass('position-relative');
        parentEl.append(icon);

        // Watch input value and availability
        const unwatch = scope.$watch(
          () => !ngModel.$isEmpty(ngModel.$viewValue) &&
                !input.matches(':disabled') &&
                !input.readOnly,
          (show) => icon.toggleClass('d-none', !show)
        );

        let timer = null;

        // Clear input value
        const clearInput = (event) => {
          event.preventDefault();

          if (input.matches(':disabled') || input.readOnly)
            return;

          if (timer) $timeout.cancel(timer);

          timer = $timeout(() => {
            timer = null;

            // Cancel pending changes
            ngModel.$rollbackViewValue();

            // Clear input value
            ngModel.$setViewValue(null);
            ngModel.$commitViewValue();
            ngModel.$render();

            // Set focus
            input.focus({ preventScroll: true });

            // Reset input state
            formUtil.resetInputState(ngModel);
          });
        };

        // Add listener
        icon.on('click', clearInput);

        // Cleanup
        let destroyed = false;

        const cleanup = () => {
          if (destroyed) return;
          destroyed = true;

          if (timer) $timeout.cancel(timer);

          unwatch();
          icon.off('click', clearInput);
          icon.remove();

          iElement.off('$destroy', cleanup);
          offDestroy();
        };

        const offDestroy = scope.$on('$destroy', cleanup);
        iElement.on('$destroy', cleanup);
      }
    })
  ])

  // Show input valid
  .directive('cmnFormShowInputValid', [
    () => ({
      restrict: 'A',
      require: 'ngModel',
      scope: false,
      link: (scope, iElement, iAttrs, ngModel) => {

        // Create icon
        const icon = angular.element(
          `<i class="cmn-form-show-input-valid fa-solid fa-check 
                     position-relative text-success ms-2 flex-shrink-0 invisible"></i>`
        );

        // Check if it is part of an input group
        const parentEl = iElement.parent();
        const targetEl = parentEl.hasClass('input-group') ? parentEl : iElement;

        // Add icon
        targetEl.after(icon);

        // Watch input validity
        const unwatch = scope.$watch(
                // Check icon allways invisible
          () => iAttrs.cmnFormShowInputValid !== 'true' &&
                ngModel.$valid === true &&
                !iElement[0].matches(':disabled'),
          (isValid) => {
            icon.toggleClass('invisible', !isValid);
          }
        );

        // Cleanup
        let destroyed = false;

        const cleanup = () => {
          if (destroyed) return;
          destroyed = true;

          unwatch();
          icon.remove();
          iElement.off('$destroy', cleanup);
          offDestroy();
        };

        const offDestroy = scope.$on('$destroy', cleanup);
        iElement.on('$destroy', cleanup);
      }
    })
  ])

  // Radio group clear and valid icons
  .directive('cmnFormRadioIcons', [
    '$timeout',
    'formUtil',
    ($timeout, formUtil) => ({
      restrict: 'A',
      require: '^^cmnForm',
      scope: false,
      link: (scope, iElement, iAttrs, formUi) => {

        // Get form and radio group name
        const form = iElement[0].closest('form');
        const name = iAttrs.cmnFormRadioIcons;

        if (!form || !name) return;

        // Get radio group
        const getRadios = () =>
          formUtil.getNamedFields(form, name)
                  .filter(el => el.type === 'radio');

        // Get selected and enabled radio
        const getSelected = () =>
          getRadios().find(el =>
            el.checked && !el.matches(':disabled'));

        // Create clear icon
        const clearIcon = angular.element(
          `<i class="fa-solid fa-x fa-2xs text-primary
                     position-absolute cursor-pointer d-none"
              style="top:10px"></i>`
        );

        // Create valid icon
        const validIcon = angular.element(
          `<i class="fa-solid fa-check text-success
                     ms-5 flex-shrink-0 invisible"></i>`
        );

        // Add icons
        iElement.addClass('position-relative');
        iElement.append(clearIcon);
        iElement.append(validIcon);

        // Watch radio group state
        const unwatch = scope.$watchCollection(
          () => {
            const radios = getRadios();

            return [
              !!getSelected(),
              radios.length > 0 &&
              radios.every(el =>
                formUtil.getControl(el)?.$valid === true)
            ];
          },
          ([canClear, isValid]) => {
            clearIcon.toggleClass('d-none', !canClear);
            validIcon.toggleClass('invisible', !isValid);
          }
        );

        let timer = null;

        // Clear radio group
        const clearRadio = (event) => {
          event.preventDefault();

          if (timer) $timeout.cancel(timer);

          timer = $timeout(() => {
            timer = null;

            const ctrl = formUtil.getControl(getSelected());
            if (!ctrl) return;

            // Cancel pending changes
            getRadios().forEach(el =>
              formUtil.getControl(el)?.$rollbackViewValue());

            // Clear model value
            ctrl.$setViewValue(null);
            ctrl.$commitViewValue();
            ctrl.$render();

            // Set focus and reset group state
            formUi.focusField(name, false);
            formUi.resetFieldState(name);
          });
        };

        // Add listener
        clearIcon.on('click', clearRadio);

        // Cleanup
        let destroyed = false;

        const cleanup = () => {
          if (destroyed) return;
          destroyed = true;

          if (timer) $timeout.cancel(timer);

          unwatch();
          clearIcon.off('click', clearRadio);
          clearIcon.remove();
          validIcon.remove();

          iElement.off('$destroy', cleanup);
          offDestroy();
        };

        const offDestroy = scope.$on('$destroy', cleanup);
        iElement.on('$destroy', cleanup);
      }
    })
  ])

  // Show input invalid
  .directive('cmnFormShowInputInvalid', [
    () => ({
      restrict: 'A',
      require: '^^cmnForm',
      scope: false,
      link: (scope, iElement, iAttrs, formUi) => {

        // Watch input validation display
        const unwatch = scope.$watch(
          () => {
            const name = iAttrs.cmnFormShowInputInvalid ||
                        iElement[0].name;

            return !!(name && formUi.isFieldInvalid?.(name));
          },
          (isInvalid) => {
            iElement.toggleClass('border-danger', isInvalid);
          }
        );

        // Cleanup
        let destroyed = false;

        const cleanup = () => {
          if (destroyed) return;
          destroyed = true;

          unwatch();
          iElement.off('$destroy', cleanup);
          offDestroy();
        };

        const offDestroy = scope.$on('$destroy', cleanup);
        iElement.on('$destroy', cleanup);
      }
    })
  ])

  // Bootstrap language tooltip
  .directive('cmnBsLangTooltip', [
    function() {
      return {
        restrict: 'A',
        link: function(scope, element, attrs) {

          // Watch data-bs-title changes
          attrs.$observe('bsTitle', function(newValue) {
            if (newValue) {
              const existingTooltip = bootstrap.Tooltip.getInstance(element[0]);
              if (existingTooltip)
                    existingTooltip.setContent({ '.tooltip-inner': newValue });
              else  new bootstrap.Tooltip(element[0]);
            }
          });

          // Remove tooltip on destroy
          scope.$on('$destroy', function() {
            const tooltip = bootstrap.Tooltip.getInstance(element[0]);
            if (tooltip) tooltip.dispose();
          });
        }
      };
    }
  ])
  
  // Bootstrap auto close navbar
  .directive('cmnBsAutoCloseNavbar', [
    '$injector',
    function($injector) {
      return {
        restrict: 'A',
        link: function(scope, element) {

          // Get elements
          const collapse = element[0];
          const navbar = collapse.closest('.navbar');

          // Bootstrap collapse instance initialization
          const bsCollapse = bootstrap.Collapse.getOrCreateInstance(
            collapse, { toggle: false }
          );

          // Close navbar
          const closeNavbar = () => {
            if (collapse.classList.contains('show'))
              bsCollapse.hide();
          };

          // Close on successful state change (optional)
          const deregisterTransition = $injector.has('$transitions')
            ? $injector.get('$transitions').onSuccess({}, closeNavbar)
            : null;

          // Handle click
          const handleClick = (event) => {

            // Check elements
            if (!navbar || !(event.target instanceof Element))
              return;

            // Close on outside click
            if (!navbar.contains(event.target)) {
              closeNavbar();
              return;
            }

            // Ignore clicks outside the collapse content
            if (!collapse.contains(event.target)) return;

            // Ignore dropdown toggle
            if (event.target.closest('[data-bs-toggle="dropdown"]'))
              return;

            // Get clicked interactive element
            const target = event.target.closest('a, button, .dropdown-item');

            // Close on menu item selection
            if (target &&
                !target.matches(':disabled, .disabled, [aria-disabled="true"]'))
              closeNavbar();
          };

          // Add listener
          document.addEventListener('click', handleClick);

          // Cleanup
          scope.$on('$destroy', () => {
            document.removeEventListener('click', handleClick);
            deregisterTransition?.();
            bsCollapse.dispose();
          });
        }
      };
    }
  ])

  // Bootstrap navbar overlay
  .directive('cmnBsNavbarOverlay', [
    function() {
      return {
        restrict: 'A',
        link: function(scope, element) {

          // Get navbar
          const navbar = element[0].closest('.navbar');
          if (!navbar) return;

          // Always expanded navbar
          if (navbar.classList.contains('navbar-expand'))
            return;

          // Bootstrap breakpoints
          const breakpoints = {
            sm:   576,
            md:   768,
            lg:   992,
            xl:  1200,
            xxl: 1400
          };

          // Get navbar breakpoint
          const breakpoint = Object.keys(breakpoints).find(key =>
            navbar.classList.contains(`navbar-expand-${key}`)
          );

          // Create media query
          const media = breakpoint
            ? window.matchMedia(
                `(min-width: ${breakpoints[breakpoint]}px)`
              )
            : null;

          // Set overlay class
          const update = () => {
            element.toggleClass(
              'cmn-bs-navbar-overlay',
              !media || !media.matches
            );
          };

          // Initialize
          update();

          // Watch breakpoint changes
          media?.addEventListener('change', update);

          // Cleanup
          let destroyed = false;

          const cleanup = () => {
            if (destroyed) return;
            destroyed = true;

            document.removeEventListener('click', handleClick);
            deregisterTransition?.();
            bsCollapse.dispose();

            element.off('$destroy', cleanup);
            offDestroy();
          };

          const offDestroy = scope.$on('$destroy', cleanup);
          element.on('$destroy', cleanup);
        }
      };
    }
  ])

  // Language selection
  .directive('cmnLangSelection', [
    'util',
    function(util) {

			// Controller
			const langSelectionController = [
        '$rootScope',
				'$scope',
        'lang',  
				function($rootScope, $scope, lang) {
					console.log('Language selection controller...');

          // Set scope methods
          $scope.methods = {

            // Change language
            changeLanguage: (id) => {
              lang.set(id)
              .then(() => { $rootScope.lang = lang.get(); })
              .catch(e => console.error(e));
            }
          };
				}
			];

      return {
				restrict: 'EA',
        replace: true,
				scope: {
          imgPath: "@?"
        },
				controller: langSelectionController,
				template:`<li class="nav-item rounded dropdown dropdown-animation" 
                      ng-show="$root.lang.available && $root.lang.available.length > 1">
                    <button class="nav-link dropdown-toggle text-capitalize
                                   d-flex align-items-center"
                            type="button"
                            data-bs-toggle="dropdown"
                            aria-expanded="false">
                      <img class="me-2"
                           ng-if="$root.lang.available[$root.lang.index].img"
                           ng-src="{{imgPath}}{{$root.lang.available[$root.lang.index].img}}.png"
                           alt="flag"
                           height="22">
                      <span class="d-inline-block text-capitalize me-1"
                            ng-attr-lang="{{ $root.lang.id }}">
                        {{ $root.lang.available[$root.lang.index].local_name }}
                      </span>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end bg-body-tertiary">
                      <li ng-repeat="x in $root.lang.available track by x.id"
                          ng-if="x.id !== $root.lang.id">
                        <button class="dropdown-item
                                      d-flex align-items-center"
                                type="button"
                                ng-click="methods.changeLanguage(x.id)">
                          <img class="me-2"
                               ng-if="x.img"
                               ng-src="{{imgPath}}{{x.img}}.png"
                               alt="flag"
                               height="22">
                          <span class="d-inline-block text-capitalize"
                                ng-attr-lang="{{ x.id }}">
                            {{ x.name }}
                          </span>
                          <span class="ms-1"
                                ng-if="x.name !== x.local_name">
                            ({{ x.local_name }})
                          </span>
                        </button>
                      </li>
                    </ul>
                  </li>`,

				// Compile 
				compile: () => {
					
					return {
						
						// Pre-link
						pre: (scope) => {
              if (!util.isObjectHasKey(scope, 'imgPath') ||
                  !util.isString(scope.imgPath))
                scope.imgPath = "../common/media/image/countries/";
						}
					};
				}
			};
		}
	])
  
  // Change theme
  .directive('cmnChangeTheme', [
    'util',
    function(util) {

			// Controller
			const changeThemeController = [
        '$rootScope',
				'$scope',
				function($rootScope, $scope) {
					console.log('Change theme controller...');

          // Set scope methods
          $scope.methods = {

            // Toggle theme
            toggleTheme: () => {
              $rootScope.theme = $rootScope.theme === "dark" ? "light" : "dark";
              util.localStorage('set', $scope.localStorageKey, $rootScope.theme);
              if (util.isFunction($scope.callback))
                $scope.callback();
            },
          };
				}
			];

      return {
				restrict: 'EA',
        replace: true,
				scope: {
          localStorageKey: "@?",
          callback: "&?"
        },
				controller: changeThemeController,
				template:`<li class="nav-item rounded text-small-caps">
                    <button class="nav-link"
                            type="button"
                            ng-click="methods.toggleTheme()">
                      <i class="fa-solid me-1 me-{{breakpoint}}-0"
                         ng-class="{'fa-sun text-warning': $root.theme === 'dark',
                                    'fa-moon': $root.theme === 'light'}">
                      </i>
                      <span class="d-inline-block text-capitalize"
                            ng-class="{'d-{{breakpoint}}-none': breakpoint}">
                        {{ $root.lang.data['appearance'] }}
                      </span>
                    </button>
                  </li>`,

				// Compile 
				compile: () => {
					
					return {
						
						// Pre-link
						pre: (scope, iElement) => {

              // Check local storige key
              if (!util.isObjectHasKey(scope, 'localStorageKey') ||
                  !util.isString(scope.localStorageKey) ||
                  scope.localStorageKey.trim() === '')
                    scope.localStorageKey = "theme";
              else  scope.localStorageKey = scope.localStorageKey.trim();

              // Check navbar expand breaking point
              const navbar = iElement[0].closest('.navbar');
              if (navbar) {
                      const regex = /\bnavbar-expand-(sm|md|lg|xl|xxl)\b/;
                      const match = navbar?.className.match(regex);
                      scope.breakpoint = match ? match[1] : null;
              } else  scope.breakpoint = null;
						}
					};
				}
			};
		}
	]);

})(window, angular);