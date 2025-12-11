export function getRoot() {
    const root = document.getElementById("app");
    if (!root) {
        throw new Error("Root element with id 'app' not found");
    }
    return root;
}

export function clear(el) {
    while (el.firstChild) {
        el.removeChild(el.firstChild);
    }
}

export function create(tag, options = {}) {
    const element = document.createElement(tag);
    
    // Set attributes
    if (options.attributes) {
        Object.entries(options.attributes).forEach(([key, value]) => {
            element.setAttribute(key, value);
        });
    }
    
    // Set properties
    if (options.properties) {
        Object.entries(options.properties).forEach(([key, value]) => {
            element[key] = value;
        });
    }
    
    // Set text content
    if (options.text) {
        element.textContent = options.text;
    }
    
    // Set innerHTML
    if (options.html) {
        element.innerHTML = options.html;
    }
    
    // Add CSS classes
    if (options.classes) {
        if (Array.isArray(options.classes)) {
            element.classList.add(...options.classes);
        } else {
            element.classList.add(options.classes);
        }
    }
    
    // Set inline styles
    if (options.styles) {
        Object.entries(options.styles).forEach(([key, value]) => {
            element.style[key] = value;
        });
    }
    
    // Add event listeners
    if (options.events) {
        Object.entries(options.events).forEach(([event, handler]) => {
            element.addEventListener(event, handler);
        });
    }
    
    // Append to parent
    if (options.parent) {
        options.parent.appendChild(element);
    }
    
    return element;
}