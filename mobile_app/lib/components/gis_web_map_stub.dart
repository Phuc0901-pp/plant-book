import 'package:flutter/widgets.dart';

class GisWebMapView extends StatelessWidget {
  final String html;
  final void Function(int plantId)? onPlantIdTap;
  final VoidCallback? onFullscreenTap;

  const GisWebMapView({
    super.key,
    required this.html,
    this.onPlantIdTap,
    this.onFullscreenTap,
  });

  @override
  Widget build(BuildContext context) {
    return const SizedBox.shrink();
  }
}
