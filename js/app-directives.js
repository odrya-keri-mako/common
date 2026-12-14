;(function(window, angular) {

  'use strict';

  // Application directives module
  angular.module('app.directives', [])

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

            media?.removeEventListener('change', update);
            element.removeClass('cmn-bs-navbar-overlay');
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