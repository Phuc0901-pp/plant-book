const fs = require('fs');
const path = require('path');
const { describe, it, assert } = require('../test-framework');

describe('Suite 80: Flutter Mobile SSE Streaming Parity & Accessibility Gate', () => {
  const rootDir = path.join(__dirname, '../../..');
  const mobileDir = path.join(rootDir, 'mobile_app');

  it('80.1 Mobile api_public_ai_ext.dart implements AiStreamEvent, parseAiSseFrame & streamAiChatMessage with JSON fallback', () => {
    const extSrc = fs.readFileSync(path.join(mobileDir, 'lib/services/api/api_public_ai_ext.dart'), 'utf8');
    assert.ok(extSrc.includes('class AiStreamEvent'));
    assert.ok(extSrc.includes('AiStreamEvent? parseAiSseFrame('));
    assert.ok(extSrc.includes('Stream<AiStreamEvent> streamAiChatMessage('));
    assert.ok(extSrc.includes("'/api/ai/chat/stream'") || extSrc.includes("'/ai/chat/stream'"));
    assert.ok(extSrc.includes("contentType.contains('text/event-stream')"));
    assert.ok(extSrc.includes('sendAiChatDetailed('));
    assert.ok(extSrc.includes('Future<String?> sendAiChatMessage('));
  });

  it('80.2 Mobile ai_chat_page.dart consumes SSE stream, renders >=48dp high-contrast follow-up chips & prevents 375px AppBar overflow', () => {
    const pageSrc = fs.readFileSync(path.join(mobileDir, 'lib/pages/ai_chat_page.dart'), 'utf8');
    assert.ok(pageSrc.includes('streamAiChatMessage('));
    assert.ok(pageSrc.includes('_followUpSuggestions'));
    assert.ok(pageSrc.includes("Key('ai_followup_chips_bar')"));
    assert.ok(pageSrc.includes('minHeight: 48'));
    assert.ok(pageSrc.includes('Size(48, 48)'));
    assert.ok(pageSrc.includes('0xFF0F172A'));
    assert.ok(pageSrc.includes('Expanded(') && pageSrc.includes('TextOverflow.ellipsis'));
  });

  it('80.3 Mobile Flutter unit & widget test suite covers SSE parsing, streaming, JSON fallback & 375x812 layout', () => {
    const testPath = path.join(mobileDir, 'test/ai_chat_stream_test.dart');
    assert.ok(fs.existsSync(testPath));
    const testSrc = fs.readFileSync(testPath, 'utf8');
    assert.ok(testSrc.includes('MockClient.streaming'));
    assert.ok(testSrc.includes('parseAiSseFrame'));
    assert.ok(testSrc.includes('375, 812'));
    assert.ok(testSrc.includes('greaterThanOrEqualTo(48.0)'));
  });
});
