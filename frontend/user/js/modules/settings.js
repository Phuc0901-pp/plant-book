import { api, API, token } from '../core/api.js';
import { toast, esc } from '../core/utils.js';
import {
  getAlertRuleSources,
  getOwnedFarms,
  getDevicesForFarm,
  getMetricsForDevice,
  findDeviceIdForMetric
} from './alert-rule-sources.js';

const deps = {
  api,
  API,
  getToken: () => token,
  toast,
  esc,
  getAlertRuleSources,
  getOwnedFarms,
  getDevicesForFarm,
  getMetricsForDevice,
  findDeviceIdForMetric,
  loadThresholdRules: () => loadThresholdRules(),
  loadFarmerTeamRbac: () => loadFarmerTeamRbac()
};

export async function loadUserSettings() { return window.PBSettingsProfile.loadUserSettings(deps); }
export function switchSettingsSubtab(subtab) { return window.PBSettingsSubtabs.switchSettingsSubtab(subtab, deps); }
export async function uploadUserAvatar(file) { return window.PBSettingsProfile.uploadUserAvatar(file, deps); }
export async function saveUserProfile() { return window.PBSettingsProfile.saveUserProfile(deps); }
export async function changeUserPassword() { return window.PBSettingsProfile.changeUserPassword(deps); }

export function applySubRoleUiRestrictions(user) { return window.PBSettingsRbacUi.applySubRoleUiRestrictions(user); }

export async function loadThresholdRules() { return window.PBSettingsThresholdList.loadThresholdRules(deps); }
export function renderThresholdRulesUI(rules) { return window.PBSettingsThresholdList.renderThresholdRulesUI(rules, deps); }
export async function applyQuickThresholdTemplate(tplKey) { return window.PBSettingsThresholdList.applyQuickThresholdTemplate(tplKey, deps); }
export async function toggleThresholdRuleEnabled(id, isEnabled) { return window.PBSettingsThresholdList.toggleThresholdRuleEnabled(id, isEnabled, deps); }
export async function deleteThresholdRule(id) { return window.PBSettingsThresholdList.deleteThresholdRule(id, deps); }

export function onRuleFarmChange() { return window.PBSettingsThresholdConditions.onRuleFarmChange(deps); }
export function addConditionRow(data = null) { return window.PBSettingsThresholdConditions.addConditionRow(data, deps); }
export function onConditionDeviceChange(rowId) { return window.PBSettingsThresholdConditions.onConditionDeviceChange(rowId, deps); }
export function onCustomUnitInput(rowId) { return window.PBSettingsThresholdConditions.onCustomUnitInput(rowId, deps); }
export function removeConditionRow(rowId) { return window.PBSettingsThresholdConditions.removeConditionRow(rowId, deps); }
export function onConditionMetricChange(rowId) { return window.PBSettingsThresholdConditions.onConditionMetricChange(rowId, deps); }
export function getConditionsFromUI() { return window.PBSettingsThresholdConditions.getConditionsFromUI(deps); }
export function updateRuleConditionsSummary() { return window.PBSettingsThresholdConditions.updateRuleConditionsSummary(deps); }

export function onRuleCategoryChange(category) { return window.PBSettingsThresholdForm.onRuleCategoryChange(category, deps); }
export function updateRuleLivePreview() { return window.PBSettingsThresholdForm.updateRuleLivePreview(); }
export function onNotifyTimeTypeChange() { return window.PBSettingsThresholdForm.onNotifyTimeTypeChange(); }
export async function openAddThresholdRuleModal() { return window.PBSettingsThresholdModal.openAddThresholdRuleModal(deps); }
export async function editThresholdRule(id) { return window.PBSettingsThresholdModal.editThresholdRule(id, deps); }
export function closeThresholdRuleModal() { return window.PBSettingsThresholdModal.closeThresholdRuleModal(); }
export async function saveThresholdRule(e) { return window.PBSettingsThresholdForm.saveThresholdRule(e, deps); }

export async function loadFarmerTeamRbac() { return window.PBSettingsTeamList.loadFarmerTeamRbac(deps); }
export async function toggleTeamMemberFinance(memberId, nextVal) { return window.PBSettingsTeamList.toggleTeamMemberFinance(memberId, nextVal, deps); }
export async function copyTeamMemberRoleApiLink(subRole, farmId) { return window.PBSettingsTeamList.copyTeamMemberRoleApiLink(subRole, farmId, deps); }
export async function deleteFarmerTeamMember(memberId, memberName) { return window.PBSettingsTeamList.deleteFarmerTeamMember(memberId, memberName, deps); }

export async function onTeamMemberFarmOrScopeChange() { return window.PBSettingsTeamPlantPicker.onTeamMemberFarmOrScopeChange(deps); }
export function renderTeamMemberPlantGrid() { return window.PBSettingsTeamPlantPicker.renderTeamMemberPlantGrid(deps); }
export function toggleSinglePlantForMember(plantId) { return window.PBSettingsTeamPlantPicker.toggleSinglePlantForMember(plantId, deps); }
export function togglePlotPlantsForMember(plotName) { return window.PBSettingsTeamPlantPicker.togglePlotPlantsForMember(plotName, deps); }
export function selectAllFarmPlantsForMember(selectAll = true) { return window.PBSettingsTeamPlantPicker.selectAllFarmPlantsForMember(selectAll, deps); }
export function selectFarmPlantRangeForMember() { return window.PBSettingsTeamPlantPicker.selectFarmPlantRangeForMember(deps); }

export function selectTeamMemberRoleCard(roleVal) { return window.PBSettingsTeamModal.selectTeamMemberRoleCard(roleVal); }
export function onTeamMemberSubRoleChange() { return window.PBSettingsTeamModal.onTeamMemberSubRoleChange(); }
export function setTeamMemberPlantScope(scopeVal) { return window.PBSettingsTeamModal.setTeamMemberPlantScope(scopeVal, deps); }
export async function openFarmerTeamMemberModal(memberId = null) { return window.PBSettingsTeamModal.openFarmerTeamMemberModal(memberId, deps); }
export function closeFarmerTeamMemberModal() { return window.PBSettingsTeamModal.closeFarmerTeamMemberModal(); }
export async function submitFarmerTeamMemberForm() { return window.PBSettingsTeamModal.submitFarmerTeamMemberForm(deps); }

Object.assign(window, {
  loadUserSettings,
  switchSettingsSubtab,
  uploadUserAvatar,
  saveUserProfile,
  changeUserPassword,
  applySubRoleUiRestrictions,
  loadThresholdRules,
  onRuleFarmChange,
  addConditionRow,
  onConditionDeviceChange,
  onCustomUnitInput,
  removeConditionRow,
  onConditionMetricChange,
  getConditionsFromUI,
  updateRuleConditionsSummary,
  onRuleCategoryChange,
  updateRuleLivePreview,
  onNotifyTimeTypeChange,
  openAddThresholdRuleModal,
  editThresholdRule,
  closeThresholdRuleModal,
  saveThresholdRule,
  applyQuickThresholdTemplate,
  toggleThresholdRuleEnabled,
  deleteThresholdRule,
  loadFarmerTeamRbac,
  toggleTeamMemberFinance,
  copyTeamMemberRoleApiLink,
  deleteFarmerTeamMember,
  onTeamMemberFarmOrScopeChange,
  renderTeamMemberPlantGrid,
  toggleSinglePlantForMember,
  togglePlotPlantsForMember,
  selectAllFarmPlantsForMember,
  selectFarmPlantRangeForMember,
  selectTeamMemberRoleCard,
  onTeamMemberSubRoleChange,
  setTeamMemberPlantScope,
  openFarmerTeamMemberModal,
  closeFarmerTeamMemberModal,
  submitFarmerTeamMemberForm
});
