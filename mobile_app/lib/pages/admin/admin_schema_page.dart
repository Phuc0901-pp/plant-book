import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'admin_schema_list_page.dart';

class AdminSchemaPage extends StatefulWidget {
  const AdminSchemaPage({super.key});

  @override
  State<AdminSchemaPage> createState() => _AdminSchemaPageState();
}

class _AdminSchemaPageState extends State<AdminSchemaPage>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  int _activeTab = 0;

  final List<Map<String, dynamic>> _mockSchemas = [
    {
      'name': 'Sầu riêng (Durian)',
      'code': 'DURIAN',
      'fields': 12,
      'stages': '4 Giai đoạn (Kiến thiết, Ra hoa, Đậu trái, Thu hoạch)',
    },
    {
      'name': 'Cà phê (Coffee)',
      'code': 'COFFEE',
      'fields': 10,
      'stages': '3 Giai đoạn (Cây con, Kinh doanh, Phục hồi)',
    },
    {
      'name': 'Ca cao (Cacao)',
      'code': 'CACAO',
      'fields': 8,
      'stages': '3 Giai đoạn (Tạo tán, Ra hoa, Thu hoạch)',
    },
    {
      'name': 'Cao su (Rubber)',
      'code': 'RUBBER',
      'fields': 9,
      'stages': '2 Giai đoạn (Kiến thiết cơ bản, Cạo mủ)',
    },
  ];

  final List<Map<String, String>> _normCategories = const [
    {
      'title': 'Phương pháp tưới chuẩn',
      'items':
          'Tưới nhỏ giọt công nghệ Israel, Tưới phun mưa cục bộ, Tưới phủ gốc',
    },
    {
      'title': 'Loại phân bón hữu cơ & vi sinh',
      'items':
          'NPK 16-16-8, Phân hữu cơ vi sinh Sông Gianh, Humic Hoa Kỳ, Phân gà ủ hoai',
    },
    {
      'title': 'Loại thuốc BVTV sinh học',
      'items':
          'Anvil 5SC, Ridomil Gold 68WG, Nấm đối kháng Trichoderma, Dầu tỏi sinh học',
    },
    {
      'title': 'Lý do rụng lá / rụng hoa',
      'items':
          'Sốc nước do mưa đêm, Thiếu vi lượng Boron, Nấm Phytophthora tấn công rễ',
    },
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _tabController.addListener(_onTabChanged);
  }

  void _onTabChanged() {
    if (_tabController.index != _activeTab && mounted) {
      setState(() => _activeTab = _tabController.index);
    }
  }

  @override
  void dispose() {
    _tabController.removeListener(_onTabChanged);
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AdminScaffold(
      title: 'Cấu hình Schemas & Canh tác',
      subtitle: 'Thuộc tính động JSON & tiêu chuẩn VietGAP',
      activeRoute: 'schemas',
      actions: [
        IconButton(
          icon: const Icon(Icons.list_alt_rounded),
          tooltip: 'Danh sách thuộc tính API',
          onPressed: () {
            Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const AdminSchemaListPage()),
            );
          },
        ),
      ],
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(
              AdminTokens.sp16,
              AdminTokens.sp12,
              AdminTokens.sp16,
              AdminTokens.sp12,
            ),
            decoration: const BoxDecoration(
              color: AdminTokens.surface,
              border: Border(
                bottom: BorderSide(color: AdminTokens.border, width: 1),
              ),
            ),
            child: LucianSlidingTabs(
              tabs: const ['Schemas JSON Cây trồng', 'Tiêu chuẩn Quy trình'],
              selectedIndex: _activeTab,
              onChanged: (idx) {
                setState(() => _activeTab = idx);
                _tabController.animateTo(idx);
              },
            ),
          ),
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                ListView.builder(
                  padding: const EdgeInsets.all(AdminTokens.sp16),
                  itemCount: _mockSchemas.length,
                  itemBuilder: (context, idx) {
                    final s = _mockSchemas[idx];
                    final String code = s['code'] as String;
                    final int fieldsCount = s['fields'] as int;

                    return Container(
                      key: ValueKey('schema_$code'),
                      margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
                      padding: const EdgeInsets.all(AdminTokens.sp16),
                      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 44,
                            height: 44,
                            decoration: BoxDecoration(
                              color: AdminTokens.brandSoft,
                              borderRadius: BorderRadius.circular(AdminTokens.rMd),
                              border: Border.all(color: AdminTokens.brandBorder),
                            ),
                            alignment: Alignment.center,
                            child: const Icon(
                              Icons.tune_rounded,
                              color: AdminTokens.brand,
                              size: 22,
                            ),
                          ),
                          const SizedBox(width: AdminTokens.sp12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        s['name'] as String,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 15,
                                          color: AdminTokens.ink,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: AdminTokens.sp8),
                                    LucianStatusPill(
                                      label: '$fieldsCount trường',
                                      icon: Icons.data_object_rounded,
                                      color: AdminTokens.brandDark,
                                      backgroundColor: AdminTokens.brandSoft,
                                      borderColor: AdminTokens.brandBorder,
                                    ),
                                  ],
                                ),
                                const SizedBox(height: AdminTokens.sp4),
                                Text(
                                  'Mã schema: $code',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AdminTokens.inkSubtle,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: AdminTokens.sp8),
                                Text(
                                  s['stages'] as String,
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    color: AdminTokens.inkSecondary,
                                    fontWeight: FontWeight.w600,
                                    height: 1.35,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
                ListView.builder(
                  padding: const EdgeInsets.all(AdminTokens.sp16),
                  itemCount: _normCategories.length,
                  itemBuilder: (context, idx) {
                    final norm = _normCategories[idx];
                    return Container(
                      key: ValueKey('norm_$idx'),
                      margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
                      padding: const EdgeInsets.all(AdminTokens.sp16),
                      decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 34,
                                height: 34,
                                decoration: BoxDecoration(
                                  color: AdminTokens.brandSoft,
                                  borderRadius: BorderRadius.circular(AdminTokens.rSm),
                                  border: Border.all(color: AdminTokens.brandBorder),
                                ),
                                alignment: Alignment.center,
                                child: const Icon(
                                  Icons.checklist_rounded,
                                  color: AdminTokens.brand,
                                  size: 18,
                                ),
                              ),
                              const SizedBox(width: AdminTokens.sp12),
                              Expanded(
                                child: Text(
                                  norm['title']!,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                    fontSize: 14.5,
                                    color: AdminTokens.ink,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          const Divider(height: 1, color: AdminTokens.border),
                          const SizedBox(height: AdminTokens.sp12),
                          Text(
                            norm['items']!,
                            style: const TextStyle(
                              fontSize: 13,
                              color: AdminTokens.inkSecondary,
                              height: 1.45,
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
