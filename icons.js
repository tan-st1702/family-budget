/* Набор SVG-иконок приложения. Все иконки рисуются в 24×24 и наследуют цвет текста. */
(function () {
  const PATHS = {
    overview:
      '<rect x="3" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.2"/>',
    wallet:
      '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><path d="M16 12h5v4h-5a2 2 0 0 1 0-4Z"/>',
    receipt:
      '<path d="M6 3h12a1 1 0 0 1 1 1v17l-3.2-2-3.8 2-3.8-2L5 21V4a1 1 0 0 1 1-1Z"/><path d="M9 8h6M9 12h6M9 16h3.5"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>',
    piggy:
      '<path d="M4 13c0-3.7 3.4-6.5 7.6-6.5 1.5 0 2.9.4 4.1 1l2.8-1.8v3.9c1.5 1.1 2.5 2.4 2.5 3.6h1v4h-2.4c-.8 1.5-2.2 2.6-4 3.1V22h-4v-1.6h-3V22H5v-2.4C4.3 18.2 4 15.8 4 13Z"/><circle cx="15.8" cy="11.6" r="1" fill="currentColor" stroke="none"/><path d="M6.2 8.2C5 8.8 4.2 9.9 4.2 11.5V13h2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pencil:
      '<path d="M12 20h9"/><path d="M16.4 3.6a2.1 2.1 0 0 1 3 3L8.2 17.8 4 19l1.2-4.2L16.4 3.6Z"/>',
    trash:
      '<path d="M3 6h18"/><path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6"/><path d="M19 6l-.9 13.1A2 2 0 0 1 16.1 21H7.9a2 2 0 0 1-2-1.9L5 6"/><path d="M10 11v5.5M14 11v5.5"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
    database:
      '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
    cart:
      '<circle cx="9.5" cy="20" r="1.4"/><circle cx="17.5" cy="20" r="1.4"/><path d="M2.5 3.5h2.3l2.3 11.2h11.5l2-8.2H6"/>',
    heart:
      '<path d="M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 1 0-7.4 7.4L12 21l8.8-8a5.2 5.2 0 0 0 0-7.4Z"/>',
    car:
      '<path d="M4 16v-4l2.2-5h11.6L20 12v4H4Z"/><path d="M6.2 7 5 12h14l-1.2-5"/><path d="M3 16h18"/><circle cx="7" cy="16" r="1.5"/><circle cx="17" cy="16" r="1.5"/>',
    wifi:
      '<path d="M2.5 8.8a15.5 15.5 0 0 1 19 0"/><path d="M5.5 12.2a10.5 10.5 0 0 1 13 0"/><path d="M8.7 15.6a5.5 5.5 0 0 1 6.6 0"/><circle cx="12" cy="19" r="1.1" fill="currentColor" stroke="none"/>',
    'credit-card':
      '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6.5 15h4"/>',
    coffee:
      '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z"/><path d="M17 10h1.3a3 3 0 0 1 0 6H17"/><path d="M7 3v2.2M11 3v2.2M15 3v2.2"/>',
    plane: '<path d="M21 3 3 10.5l7 2.5 2.5 7L21 3Z"/><path d="m10 13 5-5"/>',
    gift:
      '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8c-1.5-4-6-4-6-1.5S9 8 12 8Zm0 0c1.5-4 6-4 6-1.5S15 8 12 8Z"/>',
    book:
      '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    dumbbell:
      '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
    paw:
      '<circle cx="7" cy="8" r="1.8"/><circle cx="12" cy="5.5" r="1.8"/><circle cx="17" cy="8" r="1.8"/><path d="M8 15.5c0-2.2 1.8-4 4-4s4 1.8 4 4c0 2.7-2.2 4.5-4 4.5s-4-1.8-4-4.5Z"/>',
    phone:
      '<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M11 18.5h2"/>',
    music:
      '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    shield:
      '<path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/>',
    target:
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    'trending-up': '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    alert:
      '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9.5v4.5M12 17h.01"/>',
    sparkles:
      '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
    reset:
      '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
    users:
      '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 2.9-5.5 6.5-5.5s6.5 2 6.5 5.5"/><path d="M16 5a3.5 3.5 0 0 1 0 6.8M18 14.8c2.1.7 3.5 2.4 3.5 5.2"/>',
    coins:
      '<circle cx="8" cy="8" r="5"/><path d="M18.1 10.4a5 5 0 1 0-4.2 8.6"/><path d="M7 5.8v4.4M5.3 8h3.4"/><path d="M16.2 13.4v4.4M14.5 15.6h3.4"/>',
    'calendar-check':
      '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="m8.5 15 2.2 2.2 4.6-4.6"/>',
    'arrow-down': '<path d="M12 5v14M6 13l6 6 6-6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    home:
      '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    star:
      '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
    cloud: '<path d="M7 18.5a4.7 4.7 0 0 1-1-9.3A6.3 6.3 0 0 1 18 8.8a4.8 4.8 0 0 1-1 9.7H7Z"/>',
    'log-out': '<path d="M9.5 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4.5"/><path d="m16 16.5 4.5-4.5L16 7.5"/><path d="M20.5 12H9.5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4.5A1.5 1.5 0 0 1 3.5 3H13a2 2 0 0 1 2 2v0"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'utensils':
      '<path d="M6 3v7a2.5 2.5 0 0 0 5 0V3M8.5 3v18M17 3c-1.7 2-2.5 4.3-2.5 7 0 2 1 3 2.5 3v8M17 3v10"/>'
  };

  const ICON_NAMES = Object.keys(PATHS);

  window.ICON_PATHS = PATHS;
  window.ICON_NAMES = ICON_NAMES;
  window.icon = function icon(name, className) {
    const body = PATHS[name] || PATHS.wallet;
    return (
      '<svg class="icon' +
      (className ? ' ' + className : '') +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body +
      '</svg>'
    );
  };
})();
