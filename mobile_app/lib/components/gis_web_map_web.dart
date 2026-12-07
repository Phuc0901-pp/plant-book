// ignore_for_file: avoid_web_libraries_in_flutter, deprecated_member_use
import 'dart:async';
import 'dart:convert';
import 'dart:html' as html;
import 'dart:ui_web' as ui_web;

import 'package:flutter/widgets.dart';

class GisWebMapView extends StatefulWidget {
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
  State<GisWebMapView> createState() => _GisWebMapViewState();
}

class _GisWebMapViewState extends State<GisWebMapView> {
  static int _nextViewId = 0;

  late final String _viewType;
  late final html.IFrameElement _iframe;
  StreamSubscription<html.MessageEvent>? _messageSub;

  @override
  void initState() {
    super.initState();
    _viewType = 'gis-web-map-${_nextViewId++}';
    _iframe = html.IFrameElement()
      ..style.border = 'none'
      ..style.width = '100%'
      ..style.height = '100%'
      ..setAttribute('loading', 'eager')
      ..srcdoc = widget.html;

    ui_web.platformViewRegistry.registerViewFactory(
      _viewType,
      (int viewId) => _iframe,
    );

    _messageSub = html.window.onMessage.listen((event) {
      if (!mounted || ModalRoute.of(context)?.isCurrent == false) return;
      final dynamic rawData = event.data;
      Map<dynamic, dynamic>? payload;
      if (rawData is String && rawData.trim().startsWith('{')) {
        try {
          final decoded = jsonDecode(rawData);
          if (decoded is Map) payload = decoded;
        } catch (_) {}
      } else if (rawData is Map) {
        payload = rawData;
      }
      if (payload == null) return;
      final type = payload['type'];
      if (type == 'PLANT_TAP') {
        final plantId = int.tryParse((payload['plantId'] ?? '').toString());
        if (plantId != null) {
          widget.onPlantIdTap?.call(plantId);
        }
      } else if (type == 'TOGGLE_FULLSCREEN') {
        widget.onFullscreenTap?.call();
      }
    });
  }

  @override
  void didUpdateWidget(covariant GisWebMapView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.html != oldWidget.html) {
      _iframe.srcdoc = widget.html;
    }
  }

  @override
  void dispose() {
    _messageSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return HtmlElementView(viewType: _viewType);
  }
}
