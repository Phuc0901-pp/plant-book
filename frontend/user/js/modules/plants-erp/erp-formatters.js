(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c];
    });
  }

  function parseDetails(raw) {
    if (!raw) return {};
    if (typeof raw === 'string') {
      try {
        var parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (_) {
        return {};
      }
    }
    return typeof raw === 'object' ? raw : {};
  }

  function fmtShortDate(dVal) {
    if (!dVal) return '';
    var str = String(dVal);
    var isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return isoMatch[3] + '/' + isoMatch[2] + '/' + isoMatch[1];
    var d = new Date(dVal);
    if (!isNaN(d.getTime())) {
      var dd = String(d.getDate()).padStart(2, '0');
      var mm = String(d.getMonth() + 1).padStart(2, '0');
      return dd + '/' + mm + '/' + d.getFullYear();
    }
    return str.slice(0, 10);
  }

  function formatRealtimeVi(rawVal) {
    if (!rawVal) return '—';
    var d = new Date(rawVal);
    if (isNaN(d.getTime())) return fmtShortDate(rawVal) || '—';
    var hh = String(d.getHours()).padStart(2, '0');
    var mi = String(d.getMinutes()).padStart(2, '0');
    var ss = String(d.getSeconds()).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    return hh + ':' + mi + ':' + ss + ' ' + dd + '/' + mm + '/' + d.getFullYear();
  }

  function formatLogDateTime(log) {
    if (!log) return '—';
    var details = parseDetails(log.details);
    var datePart = fmtShortDate(log.log_date || log.created_at);
    var timePart = '';
    if (details.audit_time && /^\d{1,2}:\d{2}/.test(String(details.audit_time))) {
      timePart = String(details.audit_time).slice(0, 5);
    } else if (details.performed_at || log.updated_at || log.created_at) {
      var d = new Date(details.performed_at || log.updated_at || log.created_at);
      if (!isNaN(d.getTime())) {
        var hh = String(d.getHours()).padStart(2, '0');
        var mi = String(d.getMinutes()).padStart(2, '0');
        var ss = String(d.getSeconds()).padStart(2, '0');
        if (details.performed_at) {
          timePart = hh + ':' + mi + ':' + ss;
        } else if (hh !== '00' || mi !== '00') {
          timePart = ss !== '00' ? (hh + ':' + mi + ':' + ss) : (hh + ':' + mi);
        }
      }
    }
    if (!datePart) return '—';
    return timePart ? (datePart + ' · ' + timePart) : datePart;
  }

  function resolvePlantAge(plantingDate) {
    if (!plantingDate) return '—';
    if (typeof root.calculatePlantAge === 'function') {
      return root.calculatePlantAge(plantingDate) || '—';
    }
    if (root.PBPlantsFilter && typeof root.PBPlantsFilter.calculatePlantAge === 'function') {
      return root.PBPlantsFilter.calculatePlantAge(plantingDate) || '—';
    }
    return '—';
  }

  function refreshIconsAndI18n(withDelayedIcons) {
    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      root.lucide.createIcons();
    }
    if (typeof root.refreshIcons === 'function') {
      root.refreshIcons();
    }
    if (root.PlantBookI18n && typeof root.PlantBookI18n.applyDomTranslations === 'function') {
      root.PlantBookI18n.applyDomTranslations();
    }
    if (withDelayedIcons) {
      var delay = typeof withDelayedIcons === 'number' ? withDelayedIcons : 40;
      setTimeout(function () {
        if (root.lucide && typeof root.lucide.createIcons === 'function') {
          root.lucide.createIcons();
        }
      }, delay);
    }
  }

  function refreshLucianWidgets(scope) {
    var target = scope || document;
    if (root.LucianTabs039) {
      if (typeof root.LucianTabs039.init === 'function') {
        root.LucianTabs039.init(target);
      }
      if (typeof root.LucianTabs039.syncAll === 'function') {
        root.LucianTabs039.syncAll();
      }
    }
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') {
      root.LucianCopy008.bind(target);
    }
  }

  function switchProfileTab(tab) {
    ['overview', 'logs', 'cost'].forEach(function (t) {
      var btn = document.getElementById('tab-btn-erp-' + t);
      var pane = document.getElementById('erp-tab-pane-' + t);
      if (btn) {
        if (t === tab) {
          btn.classList.add('active');
          btn.style.color = '#059669';
          btn.style.borderBottomColor = '#059669';
        } else {
          btn.classList.remove('active');
          btn.style.color = '#64748b';
          btn.style.borderBottomColor = 'transparent';
        }
      }
      if (pane) pane.style.display = (t === tab) ? 'block' : 'none';
    });
    refreshIconsAndI18n(40);
    var modal = document.getElementById('internal-plant-profile-modal');
    refreshLucianWidgets(modal || document);
    requestAnimationFrame(function () {
      refreshLucianWidgets(modal || document);
    });
  }

  root.PBPlantsErpFormatters = {
    defaultEsc: defaultEsc,
    parseDetails: parseDetails,
    fmtShortDate: fmtShortDate,
    formatRealtimeVi: formatRealtimeVi,
    formatLogDateTime: formatLogDateTime,
    resolvePlantAge: resolvePlantAge,
    refreshIconsAndI18n: refreshIconsAndI18n,
    refreshLucianWidgets: refreshLucianWidgets,
    switchProfileTab: switchProfileTab
  };
})(typeof window !== 'undefined' ? window : globalThis);
