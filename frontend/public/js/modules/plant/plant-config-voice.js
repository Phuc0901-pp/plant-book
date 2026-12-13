(function (root) {
  const DEFAULT_CONFIG = {
    water_methods: ['Tưới tay thủ công', 'Tưới nhỏ giọt', 'Tưới phun mưa', 'Tưới phun sương'],
    fertilizers: ['Phân NPK 16-16-8', 'Phân hữu cơ trùn quế', 'Phân bón lá Đầu Trâu', 'Phân chuồng hoai mục'],
    pesticides: ['Thuốc trừ sâu sinh học', 'Thuốc trừ bệnh Anvil', 'Thuốc trừ nấm Ridomil Gold', 'Chất kích thích sinh trưởng Atonik'],
    leaf_cut_reasons: ['Lá già úa/vàng', 'Lá bị sâu bệnh hại', 'Tỉa cành tạo tán', 'Tỉa bớt lá thông thoáng'],
    flower_prune_reasons: ['Tỉa hoa tàn', 'Tỉa bớt nụ còi', 'Tỉa cành tạo dáng', 'Kích thích ra chồi mới']
  };

  let activeSpeechRec = null;

  async function loadConfigurations() {
    const cfg = root.configData || DEFAULT_CONFIG;
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const data = await res.json();
        if (data.water_methods) cfg.water_methods = data.water_methods;
        if (data.fertilizers) cfg.fertilizers = data.fertilizers;
        if (data.pesticides) cfg.pesticides = data.pesticides;
        if (data.leaf_cut_reasons) cfg.leaf_cut_reasons = data.leaf_cut_reasons;
        if (data.flower_prune_reasons) cfg.flower_prune_reasons = data.flower_prune_reasons;
      }
    } catch (err) {
      console.warn('Cannot fetch configurations, using local fallbacks', err);
    }

    if (typeof root.populateDropdown === 'function') {
      root.populateDropdown('water-method-select', cfg.water_methods, 'water-method');
      root.populateDropdown('fertilizer-select', cfg.fertilizers, 'fertilizer');
      root.populateDropdown('fertilizer-supply-select', cfg.fertilizers, 'fertilizer');
      root.populateDropdown('pesticide-select', cfg.pesticides, 'pesticide');
      root.populateDropdown('pesticide-supply-select', cfg.pesticides, 'pesticide');
      root.populateDropdown('leaf-reason-select', cfg.leaf_cut_reasons, 'leaf-reason');
      root.populateDropdown('flower-reason-select', cfg.flower_prune_reasons, 'flower-reason');
    }
  }

  function resetMicButton(btnEl) {
    if (!btnEl) return;
    btnEl.style.background = '#fef2f2';
    btnEl.style.color = '#dc2626';
    btnEl.innerHTML = '<i data-lucide="mic" class="lucide-sm"></i> <span>Đọc giọng nói</span>';
    if (root.lucide) root.lucide.createIcons();
  }

  function startPublicVoiceInput(textareaId, btnEl) {
    const SpeechRec = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Trình duyệt của bạn chưa hỗ trợ nhận diện giọng nói (Web Speech API). Vui lòng sử dụng Google Chrome hoặc Safari mới nhất.');
      return;
    }

    const textarea = document.getElementById(textareaId);
    if (!textarea) return;

    if (activeSpeechRec) {
      activeSpeechRec.stop();
      activeSpeechRec = null;
      resetMicButton(btnEl);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'vi-VN';
      recognition.continuous = false;
      recognition.interimResults = false;

      if (btnEl) {
        btnEl.style.background = '#fee2e2';
        btnEl.style.color = '#991b1b';
        btnEl.innerHTML = '<i data-lucide="radio" class="lucide-spin lucide-sm"></i> <span>Đang nghe...</span>';
        if (root.lucide) root.lucide.createIcons();
      }

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          textarea.value = textarea.value ? `${textarea.value.trim()} ${transcript}` : transcript;
          if (root.showPublicToast) root.showPublicToast(`Đã ghi nhận: "${transcript}"`, 'speech');
        }
      };

      recognition.onerror = (event) => {
        console.warn('Speech recognition error:', event.error);
        if (root.showPublicToast) root.showPublicToast(`Không nhận diện được giọng nói (${event.error})`);
      };

      recognition.onend = () => {
        activeSpeechRec = null;
        resetMicButton(btnEl);
      };

      activeSpeechRec = recognition;
      recognition.start();
    } catch (err) {
      console.error('Speech recognition start error:', err);
      alert('Lỗi khởi động micro thu âm: ' + err.message);
    }
  }

  root.PBPlantConfigVoice = {
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    loadConfigurations: loadConfigurations,
    startPublicVoiceInput: startPublicVoiceInput
  };
})(typeof window !== 'undefined' ? window : globalThis);
