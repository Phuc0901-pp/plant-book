(function (root) {
  var _careRecognition = null;
  var _isCareRecording = false;
  var _careVoiceTimeout = null;
  var _careBaseNote = '';

  function isRecording() {
    return _isCareRecording;
  }

  function stopVoiceInput(silent, toastFn) {
    var notify = typeof toastFn === 'function' ? toastFn : root.toast;
    if (_careVoiceTimeout) {
      clearTimeout(_careVoiceTimeout);
      _careVoiceTimeout = null;
    }
    if (_careRecognition) {
      try { _careRecognition.stop(); } catch (_) {}
      _careRecognition = null;
    }
    _isCareRecording = false;

    var btn = document.getElementById('btn-voice-dictate');
    var micIcon = document.getElementById('mic-icon');
    var micLabel = document.getElementById('mic-label');
    var statusEl = document.getElementById('c-voice-status');

    if (btn) {
      btn.style.background = '#fef2f2';
      btn.style.color = '#dc2626';
      btn.style.borderColor = '#fca5a5';
      btn.style.boxShadow = 'none';
      btn.style.animation = 'none';
    }
    if (micIcon) {
      micIcon.setAttribute('data-lucide', 'mic');
      micIcon.classList.remove('lucide-spin');
      if (root.lucide) root.lucide.createIcons({ targets: [micIcon.parentElement || micIcon] });
    }
    if (micLabel) micLabel.textContent = 'Đọc giọng nói';
    if (statusEl) statusEl.style.display = 'none';
    if (!silent && typeof notify === 'function') {
      notify('⏹️ Đã dừng ghi âm & hoàn tất nội dung!', 'success');
    }
  }

  function startVoiceInput(toastFn) {
    var notify = typeof toastFn === 'function' ? toastFn : root.toast;
    if (_isCareRecording) {
      stopVoiceInput(false, notify);
      return;
    }

    var SpeechRecognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (typeof notify === 'function') {
        notify('Trình duyệt của bạn chưa hỗ trợ nhận diện giọng nói. Vui lòng dùng Chrome hoặc Safari mới hơn.', 'error');
      }
      return;
    }

    var btn = document.getElementById('btn-voice-dictate');
    var micIcon = document.getElementById('mic-icon');
    var micLabel = document.getElementById('mic-label');
    var noteEl = document.getElementById('c-note');
    var statusEl = document.getElementById('c-voice-status');

    try {
      var recognition = new SpeechRecognition();
      recognition.lang = 'vi-VN';
      recognition.continuous = true;
      recognition.interimResults = true;
      _careRecognition = recognition;
      _careBaseNote = (noteEl && noteEl.value ? noteEl.value : '').trim();

      recognition.onstart = function () {
        _isCareRecording = true;
        if (btn) {
          btn.style.background = '#ef4444';
          btn.style.color = '#ffffff';
          btn.style.borderColor = '#b91c1c';
          btn.style.boxShadow = '0 0 10px rgba(239, 68, 68, 0.4)';
          btn.style.animation = 'voice-pulse-btn 1.4s infinite';
        }
        if (micIcon) {
          micIcon.setAttribute('data-lucide', 'square');
          micIcon.classList.remove('lucide-spin');
          if (root.lucide) root.lucide.createIcons({ targets: [micIcon.parentElement || micIcon] });
        }
        if (micLabel) micLabel.textContent = 'Dừng ghi âm';
        if (statusEl) statusEl.style.display = 'flex';
        if (typeof notify === 'function') {
          notify('🎙️ Đang nghe... Bác hãy đọc nội dung nhật ký. Khi nói xong nhấn nút "Dừng ghi âm"!', 'info');
        }
        if (_careVoiceTimeout) clearTimeout(_careVoiceTimeout);
        _careVoiceTimeout = setTimeout(function () {
          if (_isCareRecording) {
            stopVoiceInput(true, notify);
            if (typeof notify === 'function') notify('✅ Đã hoàn tất ghi âm theo thời gian quy định.', 'success');
          }
        }, 45000);
      };

      var sessionFinalTranscript = '';
      recognition.onresult = function (event) {
        var interimTranscript = '';
        for (var i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) sessionFinalTranscript += event.results[i][0].transcript + ' ';
          else interimTranscript += event.results[i][0].transcript;
        }
        if (noteEl) {
          var fullNewText = (sessionFinalTranscript + interimTranscript).trim();
          noteEl.value = _careBaseNote ? (_careBaseNote + ' ' + fullNewText).trim() : fullNewText;
        }
      };

      recognition.onerror = function (event) {
        console.warn('Speech recognition error:', event.error);
        if (event.error === 'no-speech') return;
        stopVoiceInput(true, notify);
        if (typeof notify === 'function') {
          if (event.error === 'not-allowed') notify('Vui lòng cấp quyền Micro trong trình duyệt để sử dụng tính năng đọc giọng nói.', 'error');
          else notify('Không thể nhận diện giọng nói (' + event.error + '). Vui lòng thử lại!', 'error');
        }
      };

      recognition.onend = function () {
        if (_isCareRecording) stopVoiceInput(true, notify);
      };

      recognition.start();
    } catch (err) {
      console.error('Voice input error:', err);
      _isCareRecording = false;
      _careRecognition = null;
      if (typeof notify === 'function') notify('Lỗi khởi động nhận diện giọng nói.', 'error');
    }
  }

  root.PBCareVoice = {
    isRecording: isRecording,
    stopVoiceInput: stopVoiceInput,
    startVoiceInput: startVoiceInput
  };
})(typeof window !== 'undefined' ? window : globalThis);
