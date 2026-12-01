;(function(window, angular) {

  'use strict';

  // Boostrap module
  angular.module('app.directives', [])

  // Remove focus warning when Bootstrap modal closes
  .directive('ngBsHideModal', [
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

  // Jump to the first invalid input field
  .directive('ngFocusFirstInvalid', [
    '$timeout',
    ($timeout) => ({
      restrict: 'A',
      require: 'form',
      link: (scope, element, attrs, form) => {

        // Set focus
        const focus = () => {
          $timeout(() => {
            const inputs = element[0].querySelectorAll(
              `input:not([type="hidden"]):not([disabled]), 
               select:not([disabled]), 
               textarea:not([disabled])`
            );

            const input = [...inputs].find(element => {
              const control = form[element.name];
              return control && control.$invalid;
            });

            input?.focus();
          });
        };

        // Get modal element
        const modal = element[0].closest('.modal');

        // Set focus when modal is shown
        modal?.addEventListener('shown.bs.modal', focus);

        // Cleanup
        scope.$on('$destroy', () => {
          modal?.removeEventListener('shown.bs.modal', focus);
        });
      }
    })
  ]);

})(window, angular);