/**
 * SkillFi Global Notification System
 * Replaces native browser alerts with custom glassmorphism toasts.
 */

(function () {
    // Inject Styles if not present
    if (!document.getElementById('skillfi-toast-style')) {
        const style = document.createElement('style');
        style.id = 'skillfi-toast-style';
        style.innerHTML = `
            #toast-container {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 9999;
                display: flex;
                flex-direction: column;
                gap: 10px;
                pointer-events: none;
            }
            .skillfi-toast {
                pointer-events: auto;
                background: #CCFF00;
                color: #000000;
                padding: 12px 24px;
                border-radius: 12px;
                font-family: 'JetBrains Mono', monospace;
                font-weight: 700;
                font-size: 14px;
                box-shadow: 0 10px 30px -10px rgba(204, 255, 0, 0.4);
                border: 1px solid rgba(255, 255, 255, 0.2);
                transform: translateX(120%);
                transition: all 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55);
                display: flex;
                align-items: center;
                gap: 10px;
                min-width: 300px;
            }
            .skillfi-toast.error {
                background: #FF2E2E;
                color: #FFFFFF;
                box-shadow: 0 10px 30px -10px rgba(255, 46, 46, 0.4);
            }
            .skillfi-toast.show {
                transform: translateX(0);
            }
        `;
        document.head.appendChild(style);
    }

    // Create Container
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }

    // Global Show Toast Function
    window.showToast = function (message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `skillfi-toast ${type}`;

        let icon = type === 'success'
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';

        toast.innerHTML = `${icon} <span>${message}</span>`;
        container.appendChild(toast);

        // Animate In
        requestAnimationFrame(() => {
            toast.classList.add('show');
        });

        // Remove after 3s
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => {
                toast.remove();
            }, 400); // Wait for transition
        }, 3000);
    };

    // Override Native Alert
    window.originalAlert = window.alert;
    window.alert = function (message) {
        window.showToast(message, 'success'); // Default to success style for generic alerts
    };

    console.log("SkillFi Notifications Initialized 🟢");
})();
