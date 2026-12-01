(() => {
  const paths = {
    folder:'M3 7V5h6l2 2h10v12H3z',down:'m6 9 6 6 6-6',undo:'m8 4-5 5 5 5M3 9h10a7 7 0 0 1 7 7',redo:'m16 4 5 5-5 5m5-5H11a7 7 0 0 0-7 7',
    play:'m7 4 13 8-13 8z',pause:'M8 5v14m8-14v14',stop:'M6 6h12v12H6z',export:'M12 15V3m-4 4 4-4 4 4M4 13v7h16v-7',
    layers:'m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',book:'M3 4h6q3 0 3 3v14q0-3-3-3H3zm9 3q0-3 3-3h6v14h-6q-3 0-3 3',arrow:'m9 6 6 6-6 6',
    circuit:'M3 5h5v5H3zm13 9h5v5h-5zM8 7h5v10h3',blocks:'M3 4h6v6H3zm12 0h6v6h-6zM9 15h6v6H9zM6 10v7h3m9-7v7h-3',code:'m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
    chip:'M6 6h12v12H6zm3-4v4m6-4v4m3 3h4m-4 6h4M9 18v4m6-4v4M2 9h4m-4 6h4m3-6h6v6H9z',pointer:'m4 3 6 17 3-7 7-3z',hand:'M7 12V6q1-3 3 0v5-8q2-2 3 0v8-7q2-2 3 0v8-5q2-2 3 0v8q0 6-6 6-3 0-5-3l-5-6q0-3 3-1z',
    wire:'M3 5h4v4H3zm14 10h4v4h-4zM7 7h5v10h5',minus:'M5 12h14',plus:'M5 12h14m-7-7v14',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    terminal:'m4 7 5 5-5 5m7 0h8',sliders:'M3 6h4m5 0h9M3 17h10m5 0h3M7 3h5v6H7zm6 11h5v6h-5z',panel:'M3 4h18v16H3zm12 0v16',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-9-6v6l4 2',x:'m6 6 12 12M6 18 18 6',grip:'M9 5h.1M15 5h.1M9 12h.1m5.9 0h.1M9 19h.1m5.9 0h.1',check:'m4 12 5 5L20 6',
    rotate:'M4 9a8 8 0 1 1 1 9M3 3v6h6',copy:'M8 8h12v13H8zM4 16H3V3h13v1',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15',bolt:'m14 2-10 12h7l-1 8 10-13h-7z',save:'M3 3h15l3 3v15H3zm4 0v7h9V3M7 21v-7h10v7'
  };
  const icon = key => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key] || ''}"/></svg>`;
  Object.assign(globalThis.Lab ||= {}, {icon});
  document.querySelectorAll('[data-i]').forEach(n => n.outerHTML=icon(n.dataset.i));
})();
