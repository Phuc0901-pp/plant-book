import 'package:flutter/widgets.dart';

/// Bright Light Enterprise design tokens for the Admin Portal.
///
/// Combines Lucian UX/UI motion curves & structural hierarchy with
/// WCAG 2.2 AA contrast (>= 4.5:1) and a strict 4/8dp spacing rhythm.
abstract final class AdminTokens {
  // ---------------------------------------------------------------------------
  // Surface & Canvas (Bright Light Enterprise)
  // ---------------------------------------------------------------------------
  static const Color pageBg = Color(0xFFF8FAFC);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceMuted = Color(0xFFF1F5F9);
  static const Color surfaceSubtle = Color(0xFFF8FAFC);
  static const Color border = Color(0xFFE2E8F0);
  static const Color borderStrong = Color(0xFFCBD5E1);

  // ---------------------------------------------------------------------------
  // Typography Ink (WCAG AA/AAA on #FFFFFF and #F8FAFC)
  // ---------------------------------------------------------------------------
  static const Color ink = Color(0xFF0F172A);
  static const Color inkSecondary = Color(0xFF334155);
  static const Color inkMuted = Color(0xFF475569);
  static const Color inkSubtle = Color(0xFF64748B);

  // ---------------------------------------------------------------------------
  // Semantic Brand & Status
  // ---------------------------------------------------------------------------
  static const Color brand = Color(0xFF059669);
  static const Color brandDark = Color(0xFF047857);
  static const Color brandSoft = Color(0xFFECFDF5);
  static const Color brandBorder = Color(0xFFA7F3D0);

  static const Color info = Color(0xFF0369A1);
  static const Color infoSoft = Color(0xFFF0F9FF);
  static const Color infoBorder = Color(0xFFBAE6FD);

  static const Color warning = Color(0xFFB45309);
  static const Color warningSoft = Color(0xFFFFF7ED);
  static const Color warningBorder = Color(0xFFFED7AA);

  static const Color danger = Color(0xFFDC2626);
  static const Color dangerText = Color(0xFFB91C1C);
  static const Color dangerSoft = Color(0xFFFEF2F2);
  static const Color dangerBorder = Color(0xFFFECACA);

  // ---------------------------------------------------------------------------
  // Spacing Scale (4/8dp rhythm) & Touch Targets
  // ---------------------------------------------------------------------------
  static const double sp4 = 4.0;
  static const double sp8 = 8.0;
  static const double sp12 = 12.0;
  static const double sp16 = 16.0;
  static const double sp20 = 20.0;
  static const double sp24 = 24.0;
  static const double sp32 = 32.0;
  static const double touchMin = 48.0;

  // ---------------------------------------------------------------------------
  // Radii
  // ---------------------------------------------------------------------------
  static const double rSm = 8.0;
  static const double rMd = 12.0;
  static const double rLg = 16.0;
  static const double rXl = 20.0;
  static const double rFull = 999.0;

  // ---------------------------------------------------------------------------
  // Motion Curves & Durations (Lucian --ux-ease / --ux-spring)
  // ---------------------------------------------------------------------------
  static const Curve ease = Cubic(0.2, 0.8, 0.2, 1.0);
  static const Curve spring = Cubic(0.34, 1.45, 0.64, 1.0);

  static const Duration fastDuration = Duration(milliseconds: 180);
  static const Duration normalDuration = Duration(milliseconds: 280);
  static const Duration metricDuration = Duration(milliseconds: 520);

  /// Respects platform reduced-motion accessibility settings.
  static Duration resolveDuration(BuildContext context, Duration normal) {
    return MediaQuery.disableAnimationsOf(context) ? Duration.zero : normal;
  }

  // ---------------------------------------------------------------------------
  // Elevation & Surface Decorations
  // ---------------------------------------------------------------------------
  static const List<BoxShadow> cardShadow = [
    BoxShadow(
      color: Color(0x0A0F172A), // rgba(15, 23, 42, 0.04)
      blurRadius: 10,
      offset: Offset(0, 2),
    ),
  ];

  /// Standard bright enterprise card decoration with 1px hairline border
  /// and subtle slate shadow.
  static BoxDecoration cardDecoration({
    Color? borderColor,
    Color? backgroundColor,
    double radius = rLg,
    bool withShadow = true,
  }) {
    return BoxDecoration(
      color: backgroundColor ?? surface,
      borderRadius: BorderRadius.circular(radius),
      border: Border.all(color: borderColor ?? border, width: 1),
      boxShadow: withShadow ? cardShadow : null,
    );
  }
}
