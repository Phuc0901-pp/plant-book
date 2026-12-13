(function (root) {
  function isOwnerRole(rbac) {
    if (!rbac) return true;
    var subRole = rbac.subRole || rbac.sub_role || '';
    if (rbac.isOwner === false || rbac.isSubAccount === true || rbac.isReadonlyAuditor === true || rbac.parent_user_id != null) {
      return false;
    }
    if (subRole && subRole !== 'farm_owner') {
      return false;
    }
    return rbac.isOwner === true || subRole === 'farm_owner';
  }

  function fromUser(user) {
    if (!user) return { isOwner: true, subRole: 'farm_owner' };
    var subRole = user.sub_role || user.subRole || 'farm_owner';
    var isSub = user.role !== 'admin' && (user.parent_user_id != null || subRole !== 'farm_owner');
    return {
      isOwner: !isSub,
      subRole: subRole,
      isReadonlyAuditor: subRole === 'auditor_readonly'
    };
  }

  function getVisibleSteps(rbac) {
    var steps = (root.PBUserGuideData && Array.isArray(root.PBUserGuideData.SOP_STEPS))
      ? root.PBUserGuideData.SOP_STEPS
      : [];
    var owner = isOwnerRole(rbac);
    return steps.filter(function (step) {
      return !step.ownerOnly || owner;
    }).map(function (step) {
      return Object.assign({}, step);
    });
  }

  function isStepCompleted(stepId, state) {
    var s = state || {};
    if (stepId === 'step_farm') return Number(s.farmsCount || 0) > 0;
    if (stepId === 'step_plant_nfc') return Number(s.plantsCount || 0) > 0;
    if (stepId === 'step_care_phi') return Number(s.logsCount || 0) > 0;
    if (stepId === 'step_supplies') return Number(s.suppliesCount || 0) > 0;
    if (stepId === 'step_iot_rules') return Number(s.alertRulesCount || 0) > 0;
    if (stepId === 'step_gs1_privacy') return Boolean(s.exportedOrReviewedProfile === true || s.hasExportedOrReviewedProfile === true);
    return false;
  }

  function computeUserOnboardingProgress(state, rbac) {
    var visible = getVisibleSteps(rbac);
    var completedCount = 0;
    var nextStepId = null;
    var steps = visible.map(function (step) {
      var completed = isStepCompleted(step.id, state);
      if (completed) {
        completedCount += 1;
      } else if (nextStepId === null) {
        nextStepId = step.id;
      }
      return Object.assign({}, step, { completed: completed });
    });
    var totalSteps = steps.length;
    var percent = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;
    return {
      steps: steps,
      completedCount: completedCount,
      totalSteps: totalSteps,
      percent: percent,
      nextStepId: nextStepId
    };
  }

  root.PBUserGuideProgress = {
    isOwnerRole: isOwnerRole,
    fromUser: fromUser,
    getVisibleSteps: getVisibleSteps,
    isStepCompleted: isStepCompleted,
    computeUserOnboardingProgress: computeUserOnboardingProgress
  };
})(typeof window !== 'undefined' ? window : globalThis);
