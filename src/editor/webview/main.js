// ResX Editor Pro — Webview main.js
// Vanilla JS only — no React, no bundler. VS Code Webview UI Toolkit via extension.

(function () {
  'use strict';

  const vscode = acquireVsCodeApi();

  // ── State ──────────────────────────────────────────────────────────────────

  let state = {
    entries: [],      // { key, value, comment? }[]
    filtered: [],     // current filtered + sorted view
    isPro: false,
    fileName: '',
    filterText: '',
    sortDir: null,    // null | 'az' | 'za'
    editingCell: null, // { key, field } | null
    cultures: [],     // ['fr', 'de', 'es']
    missingKeySummary: [], // [{ lang: 'fr', missing: 5, total: 15, completeness: 67 }]
    showComment: true,
  };

  // ── DOM refs ───────────────────────────────────────────────────────────────

  const gridBody          = document.getElementById('grid-body');
  const filterInput       = document.getElementById('filter-input');
  const entryCount        = document.getElementById('entry-count');
  const errorBanner       = document.getElementById('error-banner');
  const btnAdd            = document.getElementById('btn-add');
  const btnTranslate      = document.getElementById('btn-translate');
  const cultureIndicator  = document.getElementById('culture-indicator');
  const btnSortAZ         = document.getElementById('btn-sort-az');
  const btnSortZA         = document.getElementById('btn-sort-za');
  const btnCommentToggle  = document.getElementById('btn-comment-toggle');

  // ── Extension → Webview messages ──────────────────────────────────────────

  window.addEventListener('message', (event) => {
    const msg = event.data;
    switch (msg.type) {
      case 'entries':
        state.entries = msg.entries ?? [];
        state.isPro   = msg.isPro ?? false;
        state.fileName = msg.fileName ?? '';
        state.showComment = msg.showComment !== false;
        applyCommentVisibility();
        updateProButtons();
        applyFilterAndSort();
        renderGrid();
        hideBanner();
        break;
      case 'parseError':
        showBanner(`Parse error: ${msg.error}`);
        break;
      case 'mergeConflict':
        showBanner(
          '⚠ Merge conflict detected. Resolve conflict markers in the text editor before editing here.',
          true
        );
        break;
      case 'cultureFiles':
        state.cultures = msg.cultures ?? [];
        updateCultureIndicator();
        break;
      case 'missingKeySummary':
        state.missingKeySummary = msg.data ?? [];
        updateCultureIndicator();
        break;
      case 'deleteConfirmed':
        vscode.postMessage({ type: 'deleteEntry', payload: { key: msg.key } });
        state.entries = state.entries.filter(e => e.key !== msg.key);
        applyFilterAndSort();
        renderGrid();
        break;
    }
  });

  // ── Toolbar events ─────────────────────────────────────────────────────────

  filterInput.addEventListener('input', () => {
    state.filterText = filterInput.value.toLowerCase();
    applyFilterAndSort();
    renderGrid();
  });

  btnSortAZ.addEventListener('click', () => {
    state.sortDir = 'az';
    applyFilterAndSort();
    renderGrid();
  });

  btnSortZA.addEventListener('click', () => {
    state.sortDir = 'za';
    applyFilterAndSort();
    renderGrid();
  });

  btnAdd.addEventListener('click', () => addNewRow());

  btnTranslate.addEventListener('click', () => {
    if (!state.isPro) {
      vscode.postMessage({ type: 'showUpgradePrompt', feature: 'Translate' });
    } else {
      vscode.postMessage({ type: 'translate' });
    }
  });

  btnCommentToggle.addEventListener('click', () => {
    state.showComment = !state.showComment;
    applyCommentVisibility();
    vscode.postMessage({ type: 'setShowComment', value: state.showComment });
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') { addNewRow(); }
  });

  // ── Comment visibility ─────────────────────────────────────────────────────

  function applyCommentVisibility() {
    btnCommentToggle.textContent = state.showComment ? 'Comment ✓' : 'Comment';
    document.body.classList.toggle('hide-comments', !state.showComment);
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  function renderGrid() {
    entryCount.textContent = `${state.filtered.length} entries`;
    gridBody.innerHTML = '';

    state.filtered.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'grid-row';
      row.dataset.key = entry.key;

      row.appendChild(makeKeyCell(entry));
      row.appendChild(makeEditableCell(entry, 'value', entry.value));
      row.appendChild(makeEditableCell(entry, 'comment', entry.comment ?? ''));
      row.appendChild(makeActionsCell(entry));

      gridBody.appendChild(row);
    });

    if (state.filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'grid-empty';
      empty.textContent = state.filterText
        ? 'No entries match your filter.'
        : 'No entries yet. Click "+ Add Entry" to create one.';
      gridBody.appendChild(empty);
    }
  }

  function makeKeyCell(entry) {
    const cell = document.createElement('div');
    cell.className = 'grid-cell col-key';
    cell.title = entry.key;

    const span = document.createElement('span');
    span.textContent = entry.key;
    cell.appendChild(span);

    // Click to edit key (rename)
    cell.addEventListener('dblclick', () => startKeyEdit(entry, cell));

    return cell;
  }

  function makeEditableCell(entry, field, currentValue) {
    const cell = document.createElement('div');
    cell.className = `grid-cell col-${field}`;

    const span = document.createElement('span');
    span.className = 'cell-text';
    span.textContent = currentValue;
    if (!currentValue && field === 'value') {
      span.classList.add('empty-value');
      span.textContent = '(empty)';
    }
    cell.appendChild(span);

    cell.addEventListener('click', (e) => {
      e.stopPropagation();
      startCellEdit(entry, field, currentValue, cell);
    });
    return cell;
  }

  function makeActionsCell(entry) {
    const cell = document.createElement('div');
    cell.className = 'grid-cell col-actions';

    const del = document.createElement('button');
    del.className = 'btn-delete';
    del.title = 'Delete entry';
    del.textContent = '×';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      confirmDelete(entry.key);
    });

    cell.appendChild(del);
    return cell;
  }

  // ── Inline editing ─────────────────────────────────────────────────────────

  function startCellEdit(entry, field, currentValue, cell) {
    // Only one edit at a time
    finishAnyActiveEdit();

    const input = document.createElement('textarea');
    input.className = 'cell-editor';
    input.value = currentValue;
    input.rows = Math.max(1, (currentValue.match(/\n/g) || []).length + 1);

    cell.innerHTML = '';
    cell.appendChild(input);

    // Use setTimeout to ensure DOM is ready before focusing
    setTimeout(() => {
      input.focus();
      input.select();
    }, 0);

    state.editingCell = { entry, field, cell, original: currentValue, input };

    // Use a flag to prevent double-commit on blur+tab
    let committed = false;
    const safeCommit = (value) => {
      if (committed) return;
      committed = true;
      commitEdit(value);
    };

    input.addEventListener('blur', () => safeCommit(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        committed = true;
        cancelEdit();
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        safeCommit(input.value);
        focusNextCell(entry, field);
      }
    });
  }

  function startKeyEdit(entry, cell) {
    finishAnyActiveEdit();

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cell-editor key-editor';
    input.value = entry.key;

    cell.innerHTML = '';
    cell.appendChild(input);

    setTimeout(() => {
      input.focus();
      input.select();
    }, 0);

    state.editingCell = { entry, field: 'key', cell, original: entry.key, input };

    let committed = false;
    const safeCommit = (value) => {
      if (committed) return;
      committed = true;
      commitEdit(value);
    };

    input.addEventListener('blur', () => safeCommit(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        committed = true;
        cancelEdit();
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        safeCommit(input.value);
      }
    });
  }

  function commitEdit(newValue) {
    if (!state.editingCell) { return; }
    const { entry, field, original } = state.editingCell;
    state.editingCell = null;

    if (newValue === original) {
      renderGrid();
      return;
    }

    if (field === 'key') {
      // Key rename: delete old, add new with same value/comment
      vscode.postMessage({ type: 'deleteEntry', payload: { key: entry.key } });
      vscode.postMessage({
        type: 'addEntry',
        payload: { key: newValue, value: entry.value, comment: entry.comment }
      });
      // Optimistic local update
      entry.key = newValue;
    } else {
      vscode.postMessage({
        type: 'updateEntry',
        payload: { key: entry.key, [field]: newValue }
      });
      entry[field] = newValue;
    }

    applyFilterAndSort();
    renderGrid();
  }

  function cancelEdit() {
    state.editingCell = null;
    renderGrid();
  }

  function finishAnyActiveEdit() {
    if (state.editingCell) {
      const { input } = state.editingCell;
      if (input && input.value !== undefined) {
        commitEdit(input.value);
      } else {
        cancelEdit();
      }
    }
  }

  function focusNextCell(currentEntry, currentField) {
    const fields = ['value', 'comment'];
    const idx = fields.indexOf(currentField);
    if (idx < fields.length - 1) {
      const nextField = fields[idx + 1];
      const row = gridBody.querySelector(`[data-key="${CSS.escape(currentEntry.key)}"]`);
      if (row) {
        const cells = row.querySelectorAll('.grid-cell');
        const fieldIndex = { value: 1, comment: 2 }[nextField];
        cells[fieldIndex]?.click();
      }
    } else {
      // Move to first field of next row
      const rows = [...gridBody.querySelectorAll('.grid-row')];
      const currentRow = gridBody.querySelector(`[data-key="${CSS.escape(currentEntry.key)}"]`);
      const rowIdx = rows.indexOf(currentRow);
      if (rowIdx < rows.length - 1) {
        rows[rowIdx + 1]?.querySelectorAll('.grid-cell')[1]?.click();
      }
    }
  }

  // ── Add new row ────────────────────────────────────────────────────────────

  function addNewRow() {
    finishAnyActiveEdit();

    const row = document.createElement('div');
    row.className = 'grid-row new-row';

    const keyInput = document.createElement('input');
    keyInput.type = 'text';
    keyInput.className = 'cell-editor key-editor';
    keyInput.placeholder = 'Key';

    const valueInput = document.createElement('textarea');
    valueInput.className = 'cell-editor';
    valueInput.placeholder = 'Value';
    valueInput.rows = 1;

    const commentInput = document.createElement('input');
    commentInput.type = 'text';
    commentInput.className = 'cell-editor';
    commentInput.placeholder = 'Comment (optional)';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn-save-new';
    saveBtn.textContent = '✓';
    saveBtn.title = 'Save entry';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn-cancel-new';
    cancelBtn.textContent = '×';
    cancelBtn.title = 'Cancel';

    const keyCell     = makeWrapperCell('col-key', keyInput);
    const valueCell   = makeWrapperCell('col-value', valueInput);
    const commentCell = makeWrapperCell('col-comment', commentInput);
    const actionsCell = makeWrapperCell('col-actions', saveBtn, cancelBtn);

    row.appendChild(keyCell);
    row.appendChild(valueCell);
    row.appendChild(commentCell);
    row.appendChild(actionsCell);
    gridBody.insertBefore(row, gridBody.firstChild);
    keyInput.focus();

    function save() {
      const key = keyInput.value.trim();
      if (!key) { keyInput.focus(); keyInput.classList.add('invalid'); return; }
      const duplicate = state.entries.find(e => e.key === key);
      if (duplicate) {
        keyInput.classList.add('invalid');
        keyInput.title = 'Duplicate key';
        keyInput.focus();
        return;
      }
      const entry = {
        key,
        value: valueInput.value,
        comment: commentInput.value || undefined
      };
      vscode.postMessage({ type: 'addEntry', payload: entry });
      state.entries.unshift(entry);
      applyFilterAndSort();
      renderGrid();
    }

    saveBtn.addEventListener('click', save);
    cancelBtn.addEventListener('click', () => { row.remove(); });

    [keyInput, valueInput, commentInput].forEach(el => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { row.remove(); }
      });
    });

    saveBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { save(); }
    });
  }

  function makeWrapperCell(cls, ...children) {
    const cell = document.createElement('div');
    cell.className = `grid-cell ${cls}`;
    children.forEach(c => cell.appendChild(c));
    return cell;
  }

  // ── Delete ─────────────────────────────────────────────────────────────────

  function confirmDelete(key) {
    // Ask extension to show native confirmation dialog (webview can't show modals)
    vscode.postMessage({ type: 'confirmDelete', payload: { key } });
  }

  // ── Filter & Sort ──────────────────────────────────────────────────────────

  function applyFilterAndSort() {
    let result = [...state.entries];

    if (state.filterText) {
      result = result.filter(e =>
        e.key.toLowerCase().includes(state.filterText) ||
        e.value.toLowerCase().includes(state.filterText) ||
        (e.comment ?? '').toLowerCase().includes(state.filterText)
      );
    }

    if (state.sortDir === 'az') {
      result.sort((a, b) => a.key.localeCompare(b.key));
    } else if (state.sortDir === 'za') {
      result.sort((a, b) => b.key.localeCompare(a.key));
    }

    state.filtered = result;
  }

  // ── Error banner ───────────────────────────────────────────────────────────

  function showBanner(message, withOpenTextButton = false) {
    errorBanner.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = message;
    errorBanner.appendChild(span);
    if (withOpenTextButton) {
      const btn = document.createElement('button');
      btn.textContent = 'Open as Text';
      btn.style.cssText = 'margin-left:8px;padding:2px 8px;cursor:pointer;';
      btn.addEventListener('click', () => vscode.postMessage({ type: 'reopenWithText' }));
      errorBanner.appendChild(btn);
    }
    errorBanner.classList.remove('hidden');
  }

  function hideBanner() {
    errorBanner.classList.add('hidden');
  }

  // ── Pro button updates ─────────────────────────────────────────────────────

  function updateProButtons() {
    if (state.isPro) {
      btnTranslate.textContent = '🌐 Translate';
      btnTranslate.title = 'Translate missing strings';
      btnTranslate.classList.remove('pro-button');
    } else {
      btnTranslate.textContent = '🔒 Translate';
      btnTranslate.title = 'Translate missing strings (Pro feature)';
      btnTranslate.classList.add('pro-button');
    }
  }

  // ── Culture indicator ──────────────────────────────────────────────────────

  function updateCultureIndicator() {
    if (!state.cultures || state.cultures.length === 0) {
      cultureIndicator.textContent = '';
      cultureIndicator.style.display = 'none';
      return;
    }

    cultureIndicator.style.display = 'inline-block';

    // Build culture badges with missing key counts
    const badges = state.cultures.map(lang => {
      const summary = state.missingKeySummary.find(s => s.lang === lang);
      if (!summary) {
        return `<span class="culture-badge">${lang.toUpperCase()}</span>`;
      }

      const missing = summary.missing;
      const completeness = summary.completeness;

      if (missing === 0) {
        // Fully translated
        return `<span class="culture-badge culture-complete" title="${lang.toUpperCase()}: ${completeness}% translated">${lang.toUpperCase()} ✓</span>`;
      } else {
        // Has missing keys
        return `<span class="culture-badge culture-incomplete" title="${lang.toUpperCase()}: ${missing} missing of ${summary.total}">${lang.toUpperCase()} (${missing})</span>`;
      }
    });

    cultureIndicator.innerHTML = `<span class="culture-label">Cultures:</span> ${badges.join(' ')}`;
  }

  // ── Init ───────────────────────────────────────────────────────────────────

  // Signal to extension that the webview is ready
  vscode.postMessage({ type: 'ready' });

}());
