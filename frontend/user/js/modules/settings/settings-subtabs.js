(function (root) {
  function _setSubtabButtonState(btn, active) {
    if (!btn) return;
    if (active) {
      btn.classList.add('active');
      btn.style.color = '#059669';
      btn.style.borderBottomColor = '#059669';
      btn.style.fontWeight = '800';
    } else {
      btn.classList.remove('active');
      btn.style.color = '#64748b';
      btn.style.borderBottomColor = 'transparent';
      btn.style.fontWeight = '700';
    }
  }

  function switchSettingsSubtab(subtab, deps) {
    var h = root.PBSettingsHelpers;
    var isSubAccount = h.isSubAccountUser(root._currentUserProfile);
    if (isSubAccount && (subtab === 'thresholds' || subtab === 'team')) subtab = 'profile';

    var paneThresholds = document.getElementById('subtab-pane-thresholds');
    var paneTeam = document.getElementById('subtab-pane-team');
    var paneProfile = document.getElementById('subtab-pane-profile');
    var btnThresholds = document.getElementById('subtab-btn-thresholds');
    var btnTeam = document.getElementById('subtab-btn-team-rbac');
    var btnProfile = document.getElementById('subtab-btn-profile');
    if (!paneThresholds || !paneProfile || !btnThresholds || !btnProfile) return;

    if (subtab === 'profile') {
      paneThresholds.style.display = 'none';
      if (paneTeam) paneTeam.style.display = 'none';
      paneProfile.style.display = 'block';
      _setSubtabButtonState(btnThresholds, false);
      _setSubtabButtonState(btnTeam, false);
      _setSubtabButtonState(btnProfile, true);
    } else if (subtab === 'team' && !isSubAccount) {
      paneThresholds.style.display = 'none';
      if (paneTeam) paneTeam.style.display = 'block';
      paneProfile.style.display = 'none';
      _setSubtabButtonState(btnThresholds, false);
      _setSubtabButtonState(btnTeam, true);
      _setSubtabButtonState(btnProfile, false);
      if (deps && typeof deps.loadFarmerTeamRbac === 'function') deps.loadFarmerTeamRbac();
    } else if (!isSubAccount) {
      paneThresholds.style.display = 'block';
      if (paneTeam) paneTeam.style.display = 'none';
      paneProfile.style.display = 'none';
      _setSubtabButtonState(btnThresholds, true);
      _setSubtabButtonState(btnTeam, false);
      _setSubtabButtonState(btnProfile, false);
      if (deps && typeof deps.loadThresholdRules === 'function') deps.loadThresholdRules();
    }
    h.syncTabs(document);
    h.refreshIcons();
  }

  root.PBSettingsSubtabs = { switchSettingsSubtab: switchSettingsSubtab };
})(typeof window !== 'undefined' ? window : globalThis);
