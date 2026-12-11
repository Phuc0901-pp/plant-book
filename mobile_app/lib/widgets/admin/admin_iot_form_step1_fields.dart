import 'package:flutter/material.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'admin_iot_styles.dart';

class AdminIotFormStep1Fields extends StatelessWidget {
  final TextEditingController nameController;
  final TextEditingController urlController;
  final TextEditingController pollController;
  final List<({int id, String label, int? customerId})> farmOptions;
  final int? selectedFarmId;
  final String httpMethod;
  final bool isSaving;
  final ValueChanged<int?> onFarmChanged;
  final ValueChanged<String> onMethodChanged;

  const AdminIotFormStep1Fields({
    super.key,
    required this.nameController,
    required this.urlController,
    required this.pollController,
    required this.farmOptions,
    required this.selectedFarmId,
    required this.httpMethod,
    required this.isSaving,
    required this.onFarmChanged,
    required this.onMethodChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        IotLabeledField(
          label: 'Tên thiết bị / Module *',
          child: TextFormField(
            controller: nameController,
            textInputAction: TextInputAction.next,
            decoration: iotInputDecoration(hint: 'VD: Trạm thời tiết EcoFarm #01', icon: Icons.sensors_rounded),
            validator: (val) {
              final v = (val ?? '').trim();
              if (v.isEmpty) return 'Vui lòng nhập tên module IoT.';
              if (v.length > 160) return 'Tối đa 160 ký tự.';
              return null;
            },
          ),
        ),
        const SizedBox(height: AdminTokens.sp12),
        IotLabeledField(
          label: 'Trang trại áp dụng *',
          child: DropdownButtonFormField<int>(
            value: selectedFarmId,
            isExpanded: true,
            decoration: iotInputDecoration(hint: 'Chọn trang trại', icon: Icons.agriculture_rounded),
            dropdownColor: AdminTokens.surface,
            items: farmOptions
                .map((opt) => DropdownMenuItem<int>(value: opt.id, child: Text(opt.label, maxLines: 1, overflow: TextOverflow.ellipsis)))
                .toList(),
            onChanged: isSaving ? null : onFarmChanged,
            validator: (val) => val == null ? 'Vui lòng chọn trang trại.' : null,
          ),
        ),
        const SizedBox(height: AdminTokens.sp12),
        IotLabeledField(
          label: 'API Endpoint URL *',
          child: TextFormField(
            controller: urlController,
            keyboardType: TextInputType.url,
            textInputAction: TextInputAction.next,
            decoration: iotInputDecoration(hint: 'https://api.example.com/telemetry', icon: Icons.link_rounded),
            validator: (val) {
              final v = (val ?? '').trim();
              if (v.isEmpty) return 'Vui lòng nhập API Endpoint URL.';
              final lower = v.toLowerCase();
              if (!lower.startsWith('http://') && !lower.startsWith('https://')) {
                return 'URL phải bắt đầu bằng http:// hoặc https://';
              }
              return null;
            },
          ),
        ),
        const SizedBox(height: AdminTokens.sp12),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: IotLabeledField(
                label: 'HTTP Method',
                child: Container(
                  height: AdminTokens.touchMin,
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(color: AdminTokens.surfaceSubtle, borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
                  child: Row(
                    children: ['GET', 'POST'].map((method) {
                      final selected = httpMethod == method;
                      return Expanded(
                        child: Material(
                          color: selected ? AdminTokens.surface : Colors.transparent,
                          borderRadius: BorderRadius.circular(AdminTokens.rSm),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(AdminTokens.rSm),
                            onTap: isSaving ? null : () => onMethodChanged(method),
                            child: Center(
                              child: Text(method, style: TextStyle(fontSize: 13, fontWeight: selected ? FontWeight.w800 : FontWeight.w600, color: selected ? AdminTokens.brandDark : AdminTokens.inkMuted)),
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ),
            ),
            const SizedBox(width: AdminTokens.sp12),
            Expanded(
              child: IotLabeledField(
                label: 'Chu kỳ (giây)',
                child: TextFormField(
                  controller: pollController,
                  keyboardType: TextInputType.number,
                  decoration: iotInputDecoration(hint: '300', icon: Icons.schedule_rounded),
                  validator: (val) {
                    final n = int.tryParse((val ?? '').trim());
                    return (n == null || n < 15 || n > 86400) ? '15 - 86400s' : null;
                  },
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
