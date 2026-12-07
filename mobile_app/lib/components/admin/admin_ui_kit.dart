import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui';

import 'package:flutter/material.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../admin_drawer.dart';

/// Standard enterprise shell for Admin pages with bright surface AppBar,
/// 1px hairline divider, overflow-safe title/subtitle, and optional drawer.
class AdminScaffold extends StatelessWidget {
  final String title;
  final String? subtitle;
  final String activeRoute;
  final Widget? body;
  final List<Widget>? actions;
  final PreferredSizeWidget? bottom;
  final Widget? floatingActionButton;
  final bool showDrawer;
  final VoidCallback? onRefresh;

  const AdminScaffold({
    super.key,
    required this.title,
    this.subtitle,
    required this.activeRoute,
    this.body,
    this.actions,
    this.bottom,
    this.floatingActionButton,
    this.showDrawer = true,
    this.onRefresh,
  });

  @override
  Widget build(BuildContext context) {
    final bool canPop = Navigator.canPop(context);
    final List<Widget> resolvedActions = [
      if (onRefresh != null)
        IconButton(
          icon: const Icon(Icons.refresh_rounded),
          tooltip: 'Làm mới dữ liệu',
          onPressed: onRefresh,
        ),
      if (actions != null) ...actions!,
    ];

    return Scaffold(
      backgroundColor: AdminTokens.pageBg,
      drawer: showDrawer ? AdminDrawer(activeRoute: activeRoute) : null,
      appBar: AppBar(
        backgroundColor: AdminTokens.surface,
        foregroundColor: AdminTokens.ink,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
        automaticallyImplyLeading: showDrawer || canPop,
        leading: (!showDrawer && canPop)
            ? IconButton(
                icon: const Icon(Icons.arrow_back_rounded),
                tooltip: 'Quay lại',
                onPressed: () => Navigator.maybePop(context),
              )
            : null,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: AdminTokens.ink,
                fontSize: 17,
                fontWeight: FontWeight.w700,
                letterSpacing: -0.3,
                height: 1.2,
              ),
            ),
            if (subtitle != null && subtitle!.isNotEmpty) ...[
              const SizedBox(height: 1),
              Text(
                subtitle!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: AdminTokens.brandDark,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  height: 1.2,
                ),
              ),
            ],
          ],
        ),
        actions: resolvedActions.isEmpty ? null : resolvedActions,
        bottom: _HairlineBottomBar(child: bottom),
      ),
      body: body,
      floatingActionButton: floatingActionButton,
    );
  }
}

class _HairlineBottomBar extends StatelessWidget implements PreferredSizeWidget {
  final PreferredSizeWidget? child;

  const _HairlineBottomBar({this.child});

  @override
  Size get preferredSize =>
      Size.fromHeight((child?.preferredSize.height ?? 0.0) + 1.0);

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (child != null) child!,
        Container(
          height: 1,
          width: double.infinity,
          color: AdminTokens.border,
        ),
      ],
    );
  }
}

/// Lucian #098 live metric card with tabular figures, smooth count-up,
/// reduced-motion awareness, and overflow-safe 2-column grid layout.
class LucianMetricCard extends StatelessWidget {
  final String label;
  final int value;
  final String? formattedValue;
  final String? unit;
  final IconData icon;
  final Color accentColor;
  final Color? softBg;
  final String? subtitle;
  final VoidCallback? onTap;

  const LucianMetricCard({
    super.key,
    required this.label,
    required this.value,
    this.formattedValue,
    this.unit,
    required this.icon,
    this.accentColor = AdminTokens.brand,
    this.softBg,
    this.subtitle,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final Color badgeBg = softBg ?? Color.lerp(Colors.white, accentColor, 0.12)!;
    final Duration duration =
        AdminTokens.resolveDuration(context, AdminTokens.metricDuration);
    final String semanticValue =
        '${formattedValue ?? value}${unit != null && unit!.isNotEmpty ? ' $unit' : ''}';

    final Widget content = Container(
      padding: const EdgeInsets.all(AdminTokens.sp16),
      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: AdminTokens.inkMuted,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    height: 1.25,
                  ),
                ),
              ),
              const SizedBox(width: AdminTokens.sp8),
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(10),
                ),
                alignment: Alignment.center,
                child: Icon(icon, size: 18, color: accentColor),
              ),
            ],
          ),
          const SizedBox(height: AdminTokens.sp12),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: TweenAnimationBuilder<int>(
              tween: IntTween(begin: 0, end: value),
              duration: duration,
              curve: AdminTokens.ease,
              builder: (context, animatedValue, _) {
                final String displayValue = formattedValue ?? '$animatedValue';
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.baseline,
                  textBaseline: TextBaseline.alphabetic,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      displayValue,
                      maxLines: 1,
                      style: const TextStyle(
                        color: AdminTokens.ink,
                        fontSize: 24,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.5,
                        height: 1.1,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                    if (unit != null && unit!.isNotEmpty) ...[
                      const SizedBox(width: AdminTokens.sp4),
                      Text(
                        unit!,
                        maxLines: 1,
                        style: const TextStyle(
                          color: AdminTokens.inkSubtle,
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ],
                );
              },
            ),
          ),
          if (subtitle != null && subtitle!.isNotEmpty) ...[
            const SizedBox(height: AdminTokens.sp8),
            Text(
              subtitle!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: AdminTokens.inkSubtle,
                fontSize: 11.5,
                fontWeight: FontWeight.w500,
                height: 1.25,
              ),
            ),
          ],
        ],
      ),
    );

    return Semantics(
      button: onTap != null,
      excludeSemantics: true,
      label:
          '$label: $semanticValue${subtitle != null && subtitle!.isNotEmpty ? ', $subtitle' : ''}',
      child: onTap == null
          ? content
          : Material(
              color: Colors.transparent,
              borderRadius: BorderRadius.circular(AdminTokens.rLg),
              child: InkWell(
                onTap: onTap,
                borderRadius: BorderRadius.circular(AdminTokens.rLg),
                child: content,
              ),
            ),
    );
  }
}

/// Lucian #039 horizontal sliding pill tab switcher with 44dp+ touch targets
/// and reduced-motion support.
class LucianSlidingTabs extends StatelessWidget {
  final List<String> tabs;
  final int selectedIndex;
  final ValueChanged<int> onChanged;

  const LucianSlidingTabs({
    super.key,
    required this.tabs,
    required this.selectedIndex,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    if (tabs.isEmpty) return const SizedBox.shrink();

    final Duration duration =
        AdminTokens.resolveDuration(context, AdminTokens.fastDuration);

    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp4),
      decoration: BoxDecoration(
        color: AdminTokens.surfaceMuted,
        borderRadius: BorderRadius.circular(AdminTokens.rMd),
        border: Border.all(color: AdminTokens.border, width: 1),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        physics: const BouncingScrollPhysics(),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: List.generate(tabs.length, (index) {
            final bool isSelected = index == selectedIndex;
            return Padding(
              padding: EdgeInsets.only(
                right: index == tabs.length - 1 ? 0 : AdminTokens.sp4,
              ),
              child: Semantics(
                selected: isSelected,
                button: true,
                excludeSemantics: true,
                label: tabs[index],
                child: Material(
                  color: Colors.transparent,
                  borderRadius: BorderRadius.circular(AdminTokens.rSm),
                  child: InkWell(
                    onTap: () => onChanged(index),
                    borderRadius: BorderRadius.circular(AdminTokens.rSm),
                    child: AnimatedContainer(
                      duration: duration,
                      curve: AdminTokens.ease,
                      constraints: const BoxConstraints(
                        minWidth: AdminTokens.touchMin,
                        minHeight: AdminTokens.touchMin,
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: AdminTokens.sp12,
                        vertical: AdminTokens.sp8,
                      ),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: isSelected
                            ? AdminTokens.surface
                            : Colors.transparent,
                        borderRadius: BorderRadius.circular(AdminTokens.rSm),
                        boxShadow: isSelected
                            ? const [
                                BoxShadow(
                                  color: Color(0x140F172A),
                                  blurRadius: 4,
                                  offset: Offset(0, 1),
                                ),
                              ]
                            : null,
                      ),
                      child: Text(
                        tabs[index],
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: isSelected
                              ? AdminTokens.ink
                              : AdminTokens.inkMuted,
                          fontSize: 13,
                          fontWeight:
                              isSelected ? FontWeight.w700 : FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    );
  }
}

/// Lucian #243 status badge combining a vector icon with concise text
/// so status is never communicated by color alone.
class LucianStatusPill extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color color;
  final Color? backgroundColor;
  final Color? borderColor;

  const LucianStatusPill({
    super.key,
    required this.label,
    required this.icon,
    this.color = AdminTokens.brandDark,
    this.backgroundColor,
    this.borderColor,
  });

  @override
  Widget build(BuildContext context) {
    final Color bg = backgroundColor ?? Color.lerp(Colors.white, color, 0.10)!;
    final Color border = borderColor ?? Color.lerp(Colors.white, color, 0.30)!;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AdminTokens.rFull),
        border: Border.all(color: border, width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13.5, color: color),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: color,
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                height: 1.15,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Lucian #440 empty state with vector badge, clear copy, and optional CTA.
class LucianEmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;
  final IconData actionIcon;

  const LucianEmptyState({
    super.key,
    this.icon = Icons.inbox_rounded,
    required this.title,
    this.subtitle,
    this.actionLabel,
    this.onAction,
    this.actionIcon = Icons.add_rounded,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AdminTokens.sp24),
        child: Container(
          constraints: const BoxConstraints(maxWidth: 400),
          padding: const EdgeInsets.all(AdminTokens.sp24),
          decoration: AdminTokens.cardDecoration(radius: AdminTokens.rXl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(
                  color: AdminTokens.surfaceMuted,
                  borderRadius: BorderRadius.circular(AdminTokens.rLg),
                  border: Border.all(color: AdminTokens.border, width: 1),
                ),
                alignment: Alignment.center,
                child: Icon(icon, size: 28, color: AdminTokens.inkSubtle),
              ),
              const SizedBox(height: AdminTokens.sp16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AdminTokens.ink,
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  height: 1.3,
                ),
              ),
              if (subtitle != null && subtitle!.isNotEmpty) ...[
                const SizedBox(height: AdminTokens.sp8),
                Text(
                  subtitle!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: AdminTokens.inkMuted,
                    fontSize: 13.5,
                    fontWeight: FontWeight.w400,
                    height: 1.45,
                  ),
                ),
              ],
              if (actionLabel != null && onAction != null) ...[
                const SizedBox(height: AdminTokens.sp20),
                ElevatedButton.icon(
                  onPressed: onAction,
                  icon: Icon(actionIcon, size: 18),
                  label: Text(actionLabel!),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AdminTokens.brandDark,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    minimumSize: const Size(160, AdminTokens.touchMin),
                    padding: const EdgeInsets.symmetric(
                      horizontal: AdminTokens.sp20,
                      vertical: AdminTokens.sp12,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    ),
                    textStyle: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Lucian #090 error retry state with vector badge, clear message, and 48dp CTA.
class LucianErrorState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  final String retryLabel;
  final VoidCallback? onRetry;

  const LucianErrorState({
    super.key,
    this.icon = Icons.error_outline_rounded,
    this.title = 'Không thể tải dữ liệu',
    required this.message,
    this.retryLabel = 'Thử lại',
    this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AdminTokens.sp24),
        child: Container(
          constraints: const BoxConstraints(maxWidth: 400),
          padding: const EdgeInsets.all(AdminTokens.sp24),
          decoration: AdminTokens.cardDecoration(
            borderColor: AdminTokens.dangerBorder,
            radius: AdminTokens.rXl,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(
                  color: AdminTokens.dangerSoft,
                  borderRadius: BorderRadius.circular(AdminTokens.rLg),
                  border: Border.all(color: AdminTokens.dangerBorder, width: 1),
                ),
                alignment: Alignment.center,
                child: Icon(icon, size: 28, color: AdminTokens.danger),
              ),
              const SizedBox(height: AdminTokens.sp16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AdminTokens.ink,
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  height: 1.3,
                ),
              ),
              const SizedBox(height: AdminTokens.sp8),
              Text(
                message,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AdminTokens.inkMuted,
                  fontSize: 13.5,
                  fontWeight: FontWeight.w400,
                  height: 1.45,
                ),
              ),
              if (onRetry != null) ...[
                const SizedBox(height: AdminTokens.sp20),
                ElevatedButton.icon(
                  onPressed: onRetry,
                  icon: const Icon(Icons.refresh_rounded, size: 18),
                  label: Text(retryLabel),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AdminTokens.brandDark,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    minimumSize: const Size(160, AdminTokens.touchMin),
                    padding: const EdgeInsets.symmetric(
                      horizontal: AdminTokens.sp20,
                      vertical: AdminTokens.sp12,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    ),
                    textStyle: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Overflow-safe section header with optional count pill and trailing action.
class AdminSectionHeader extends StatelessWidget {
  final String title;
  final int? count;
  final String? actionLabel;
  final IconData? actionIcon;
  final VoidCallback? onAction;

  const AdminSectionHeader({
    super.key,
    required this.title,
    this.count,
    this.actionLabel,
    this.actionIcon,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Row(
            children: [
              Flexible(
                child: Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: AdminTokens.ink,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -0.2,
                  ),
                ),
              ),
              if (count != null) ...[
                const SizedBox(width: AdminTokens.sp8),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    color: AdminTokens.surfaceMuted,
                    borderRadius: BorderRadius.circular(AdminTokens.rFull),
                    border: Border.all(color: AdminTokens.border, width: 1),
                  ),
                  child: Text(
                    '$count',
                    style: const TextStyle(
                      color: AdminTokens.inkSecondary,
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
        if (actionLabel != null && onAction != null) ...[
          const SizedBox(width: AdminTokens.sp8),
          TextButton.icon(
            onPressed: onAction,
            icon: Icon(
              actionIcon ?? Icons.arrow_forward_rounded,
              size: 16,
              color: AdminTokens.brandDark,
            ),
            label: Text(
              actionLabel!,
              style: const TextStyle(
                color: AdminTokens.brandDark,
                fontSize: 13,
                fontWeight: FontWeight.w700,
              ),
            ),
            style: TextButton.styleFrom(
              minimumSize: const Size(AdminTokens.touchMin, AdminTokens.touchMin),
              padding: const EdgeInsets.symmetric(horizontal: AdminTokens.sp12),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AdminTokens.rSm),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

// Lucian UX/UI Prompt #044 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#044
/// Expandable group card modeled on Lucian #044 (light surface, crisp plus-to-minus morph, smooth unfold).
class LucianAccordionCard extends StatelessWidget {
  final String title;
  final String? subtitle;
  final String? badgeLabel;
  final IconData leadingIcon;
  final Color accentColor;
  final Color softBg;
  final bool expanded;
  final VoidCallback onToggle;
  final Widget child;
  final Widget? trailingPill;

  const LucianAccordionCard({
    super.key,
    required this.title,
    this.subtitle,
    this.badgeLabel,
    this.leadingIcon = Icons.folder_open_rounded,
    this.accentColor = AdminTokens.brandDark,
    this.softBg = AdminTokens.brandSoft,
    required this.expanded,
    required this.onToggle,
    required this.child,
    this.trailingPill,
  });

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 260),
      curve: Curves.easeOutCubic,
      margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
      decoration: BoxDecoration(
        color: AdminTokens.surface,
        borderRadius: BorderRadius.circular(AdminTokens.rLg),
        border: Border.all(
          color: expanded ? AdminTokens.borderStrong : AdminTokens.border,
          width: 1,
        ),
        boxShadow: expanded
            ? AdminTokens.cardShadow
            : const [
                BoxShadow(
                  color: Color(0x050F172A),
                  blurRadius: 6,
                  offset: Offset(0, 2),
                ),
              ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            button: true,
            toggled: expanded,
            child: InkWell(
              onTap: onToggle,
              borderRadius: BorderRadius.vertical(
                top: const Radius.circular(AdminTokens.rLg),
                bottom: expanded
                    ? Radius.zero
                    : const Radius.circular(AdminTokens.rLg),
              ),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 58),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AdminTokens.sp16,
                    vertical: AdminTokens.sp12,
                  ),
                  child: Row(
                    children: [
                      if (badgeLabel != null && badgeLabel!.isNotEmpty) ...[
                        Text(
                          badgeLabel!,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: expanded ? accentColor : AdminTokens.inkSubtle,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                        const SizedBox(width: AdminTokens.sp8),
                      ],
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: softBg,
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                          border: Border.all(
                            color: Color.lerp(Colors.white, accentColor, 0.25)!,
                          ),
                        ),
                        alignment: Alignment.center,
                        child: Icon(leadingIcon, size: 19, color: accentColor),
                      ),
                      const SizedBox(width: AdminTokens.sp12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: AdminTokens.ink,
                                fontSize: 14.5,
                                fontWeight: FontWeight.w700,
                                letterSpacing: -0.2,
                              ),
                            ),
                            if (subtitle != null && subtitle!.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                subtitle!,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: AdminTokens.inkMuted,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      if (trailingPill != null) ...[
                        const SizedBox(width: AdminTokens.sp8),
                        trailingPill!,
                      ],
                      const SizedBox(width: AdminTokens.sp8),
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 240),
                        curve: Curves.easeOutCubic,
                        width: 30,
                        height: 30,
                        decoration: BoxDecoration(
                          color: expanded
                              ? AdminTokens.ink
                              : AdminTokens.surfaceMuted,
                          shape: BoxShape.circle,
                        ),
                        alignment: Alignment.center,
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            Container(
                              width: 11,
                              height: 2,
                              decoration: BoxDecoration(
                                color: expanded
                                    ? AdminTokens.surface
                                    : AdminTokens.ink,
                                borderRadius: BorderRadius.circular(2),
                              ),
                            ),
                            AnimatedRotation(
                              turns: expanded ? 0.25 : 0.0,
                              duration: const Duration(milliseconds: 260),
                              curve: Curves.easeOutCubic,
                              child: AnimatedOpacity(
                                opacity: expanded ? 0.0 : 1.0,
                                duration: const Duration(milliseconds: 180),
                                child: Container(
                                  width: 2,
                                  height: 11,
                                  decoration: BoxDecoration(
                                    color: expanded
                                        ? AdminTokens.surface
                                        : AdminTokens.ink,
                                    borderRadius: BorderRadius.circular(2),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          AnimatedCrossFade(
            firstChild: const SizedBox(width: double.infinity),
            secondChild: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Divider(
                  height: 1,
                  thickness: 1,
                  color: AdminTokens.border,
                ),
                Padding(
                  padding: const EdgeInsets.all(AdminTokens.sp12),
                  child: child,
                ),
              ],
            ),
            crossFadeState:
                expanded ? CrossFadeState.showSecond : CrossFadeState.showFirst,
            duration: const Duration(milliseconds: 260),
            sizeCurve: Curves.easeOutCubic,
          ),
        ],
      ),
    );
  }
}

// Lucian UX/UI Prompt #436 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#436
/// Destructive delete confirmation dialog modeled on Lucian #436.
Future<bool> showLucianDeleteConfirmDialog({
  required BuildContext context,
  required String title,
  required String message,
  String confirmLabel = 'Gỡ bỏ',
  String cancelLabel = 'Hủy',
}) async {
  const Color dangerRed = Color(0xFFD9304A);
  final bool? confirmed = await showDialog<bool>(
    context: context,
    barrierDismissible: true,
    builder: (dialogCtx) {
      return AlertDialog(
        backgroundColor: AdminTokens.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AdminTokens.rXl),
          side: const BorderSide(color: AdminTokens.border),
        ),
        contentPadding: const EdgeInsets.fromLTRB(
          AdminTokens.sp20,
          AdminTokens.sp20,
          AdminTokens.sp20,
          AdminTokens.sp16,
        ),
        content: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 320),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: AdminTokens.dangerSoft,
                  shape: BoxShape.circle,
                  border: Border.all(color: AdminTokens.dangerBorder),
                ),
                alignment: Alignment.center,
                child: const Icon(
                  Icons.delete_outline_rounded,
                  color: dangerRed,
                  size: 24,
                ),
              ),
              const SizedBox(height: AdminTokens.sp16),
              Text(
                title,
                style: const TextStyle(
                  color: AdminTokens.ink,
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.3,
                ),
              ),
              const SizedBox(height: AdminTokens.sp8),
              Text(
                message,
                style: const TextStyle(
                  color: AdminTokens.inkMuted,
                  fontSize: 13.5,
                  height: 1.5,
                ),
              ),
              const SizedBox(height: AdminTokens.sp20),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => Navigator.pop(dialogCtx, false),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AdminTokens.ink,
                        side: const BorderSide(color: AdminTokens.borderStrong),
                        minimumSize: const Size(0, AdminTokens.touchMin),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                        ),
                        textStyle: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      child: Text(cancelLabel),
                    ),
                  ),
                  const SizedBox(width: AdminTokens.sp8),
                  Expanded(
                    child: ElevatedButton(
                      onPressed: () => Navigator.pop(dialogCtx, true),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: dangerRed,
                        foregroundColor: Colors.white,
                        elevation: 0,
                        minimumSize: const Size(0, AdminTokens.touchMin),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AdminTokens.rMd),
                        ),
                        textStyle: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      child: Text(confirmLabel),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    },
  );
  return confirmed == true;
}

/// Renders either HTTP(S) network images or inline `data:image/...;base64,...` URIs cleanly.
class AdminMediaImage extends StatelessWidget {
  final String url;
  final BoxFit fit;
  final double? width;
  final double? height;
  final Widget? errorWidget;

  const AdminMediaImage({
    super.key,
    required this.url,
    this.fit = BoxFit.cover,
    this.width,
    this.height,
    this.errorWidget,
  });

  static Uint8List? tryDecodeDataUri(String raw) {
    final trimmed = raw.trim();
    if (!trimmed.toLowerCase().startsWith('data:')) return null;
    try {
      final commaIdx = trimmed.indexOf(',');
      if (commaIdx > 0 &&
          trimmed.substring(0, commaIdx).toLowerCase().contains(';base64')) {
        var b64 = trimmed.substring(commaIdx + 1).replaceAll(RegExp(r'\s+'), '');
        final mod = b64.length % 4;
        if (mod != 0) {
          b64 = b64.padRight(b64.length + (4 - mod), '=');
        }
        return base64Decode(b64);
      }
      return UriData.parse(trimmed).contentAsBytes();
    } catch (_) {
      return null;
    }
  }

  Widget _fallback() {
    return errorWidget ??
        Container(
          width: width,
          height: height,
          color: AdminTokens.surfaceMuted,
          alignment: Alignment.center,
          child: const Icon(
            Icons.broken_image_outlined,
            size: 28,
            color: AdminTokens.inkSubtle,
          ),
        );
  }

  @override
  Widget build(BuildContext context) {
    final trimmed = url.trim();
    if (trimmed.isEmpty) return _fallback();

    if (trimmed.toLowerCase().startsWith('data:')) {
      final bytes = tryDecodeDataUri(trimmed);
      if (bytes == null || bytes.isEmpty) return _fallback();
      return Image.memory(
        bytes,
        width: width,
        height: height,
        fit: fit,
        errorBuilder: (_, __, ___) => _fallback(),
      );
    }

    return Image.network(
      trimmed,
      width: width,
      height: height,
      fit: fit,
      errorBuilder: (_, __, ___) => _fallback(),
    );
  }
}
