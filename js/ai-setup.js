window.AiSetup = (function() {
  let _ctx = null;
  let _providers = [];
  let _selectedId = 'gemini';
  let _models = [];

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function(k) {
      if (k === 'className') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function(ch) {
      if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
      else if (ch) node.appendChild(ch);
    });
    return node;
  }

  async function refreshList() {
    if (!_ctx) return;
    const res = await _ctx.callApi('ai.list', {}, { method: 'GET' });
    if (res && res.ok) {
      _providers = res.providers || [];
      if (_providers.length && !_providers.some(function(p) { return p.id_ai === _selectedId; })) {
        _selectedId = _providers[0].id_ai;
      }
      await loadModelsFor(_selectedId);
      render();
    }
  }

  async function loadModelsFor(idAi) {
    _selectedId = idAi;
    const res = await _ctx.callApi('ai.katalog', { id_ai: idAi }, { method: 'GET' });
    _models = (res && res.ok && Array.isArray(res.models)) ? res.models : [];
  }

  function render() {
    const container = document.getElementById(_ctx.containerId);
    if (!container) return;
    container.innerHTML = '';

    const curProv = _providers.find(function(p) { return p.id_ai === _selectedId; }) || {};
    const provSelect = el('select', { className: 'select' }, _providers.map(function(p) {
      const opt = el('option', { value: p.id_ai, text: p.nama + (p.has_key ? ' (Key Tersimpan)' : ' (Belum Ada Key)') });
      if (p.id_ai === _selectedId) opt.selected = true;
      return opt;
    }));
    provSelect.addEventListener('change', async function() {
      await loadModelsFor(provSelect.value);
      render();
    });

    const modelSelect = el('select', { className: 'select' }, _models.map(function(m) {
      const opt = el('option', { value: m, text: m });
      if (m === curProv.model) opt.selected = true;
      return opt;
    }));

    const keyInput = el('input', {
      type: 'password',
      className: 'input',
      placeholder: curProv.has_key ? 'Tersimpan: ' + curProv.masked_key + ' (isi untuk ganti)' : 'Masukkan API Key ' + (curProv.nama || '')
    });

    const activeCheck = el('input', { type: 'checkbox' });
    activeCheck.checked = Boolean(curProv.aktif);

    const btnSaveKey = el('button', { type: 'button', className: 'btn btn-soft', text: 'Simpan API Key' });
    btnSaveKey.addEventListener('click', async function() {
      if (!keyInput.value.trim()) return _ctx.toast('Masukkan API Key terlebih dahulu.');
      const r = await _ctx.callApi('ai.kunci', { id_ai: _selectedId, api_key: keyInput.value.trim() });
      _ctx.toast(r && r.ok ? 'API Key tersimpan aman di Script Properties.' : (r.error || 'Gagal menyimpan key'));
      keyInput.value = '';
      await refreshList();
    });

    const btnDelKey = el('button', { type: 'button', className: 'btn btn-danger', text: 'Hapus Key' });
    btnDelKey.addEventListener('click', async function() {
      await _ctx.callApi('ai.hapus', { id_ai: _selectedId });
      _ctx.toast('API Key dihapus.');
      await refreshList();
    });

    const btnSaveModel = el('button', { type: 'button', className: 'btn btn-mint', text: 'Simpan & Uji Model' });
    btnSaveModel.addEventListener('click', async function() {
      const r = await _ctx.callApi('ai.model', {
        id_ai: _selectedId,
        model: modelSelect.value,
        aktif: activeCheck.checked,
        auto_test: true
      });
      if (r && r.ok) {
        const uMsg = r.uji ? (r.uji.ok ? 'Uji koneksi SUKSES!' : 'Uji gagal: ' + r.uji.error) : 'Tersimpan';
        _ctx.toast(uMsg);
        await refreshList();
      } else {
        _ctx.toast(r.error || 'Gagal menyimpan model');
      }
    });

    const card = el('div', { className: 'card card-lavender' }, [
      el('h3', { text: 'Pengaturan Multi-Penyedia AI & Failover' }),
      el('p', { className: 'badge', text: 'Kunci aman di Script Properties • Otomatis pindah saat limit (429)' }),
      el('div', { style: 'margin-top:12px' }, [
        el('label', { text: 'Pilih Penyedia AI' }),
        provSelect,
        el('label', { text: 'Pilih Model Aktif' }),
        modelSelect,
        el('label', { text: 'API Key Penyedia' }),
        keyInput,
        el('label', { style: 'display:flex;align-items:center;gap:8px;margin-bottom:12px' }, [
          activeCheck,
          el('span', { text: 'Aktifkan penyedia ini dalam rantai failover' })
        ]),
        el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' }, [btnSaveKey, btnDelKey, btnSaveModel])
      ])
    ]);

    container.appendChild(card);
  }

  return {
    pasang: function(ctx) {
      _ctx = ctx;
      refreshList();
    }
  };
})();
