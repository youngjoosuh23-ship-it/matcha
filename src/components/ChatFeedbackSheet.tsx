import { useState } from 'react';
import Sheet from './Sheet';
import { sendChatFeedback } from '../lib/firebase';
import { useLanguage } from '../lib/i18n';
import { inputStyle } from '../design/tokens';
import type { Chat } from '../types';

// 커피챗 종료 직후: 다시 만나고 싶어요 / 신고 / 건너뛰기
export default function ChatFeedbackSheet({ chat, myUid, onClose }: { chat: Chat; myUid: string; onClose: () => void }) {
  const { t } = useLanguage();
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const otherId = chat.participants.find(p => p !== myUid) ?? '';
  const otherName = chat.participantNames?.[otherId] ?? '';

  const send = async (kind: 'recommend' | 'report') => {
    try { await sendChatFeedback(chat, myUid, kind, note); } catch (e) { console.error('feedback:', e); }
    onClose();
  };

  return (
    <Sheet onClose={onClose} z="z-[80]" center className="p-6 space-y-4" role="dialog">
      <p className="text-lg font-bold text-zinc-800 pt-2">{t(`${otherName}님과의 커피챗 어땠어요?`, `How was your chat with ${otherName}?`)}</p>
      {reporting ? (
        <>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={t('무슨 일이 있었나요? (영업·권유, 불쾌한 행동 등)', 'What happened? (sales pitch, inappropriate behaviour, …)')}
            className="w-full px-4 py-3 rounded-2xl text-sm outline-none resize-none"
            style={inputStyle}
          />
          <button onClick={() => send('report')} className="w-full py-3.5 rounded-2xl font-bold text-white" style={{ background: 'rgba(239,68,68,0.85)' }}>
            {t('신고 보내기', 'Send report')}
          </button>
        </>
      ) : (
        <>
          <button onClick={() => send('recommend')} className="w-full py-3.5 rounded-2xl font-bold text-white" style={{ background: '#1a2418' }}>
            {t('다시 만나고 싶어요', "I'd meet again")}
          </button>
          <button onClick={() => setReporting(true)} className="w-full py-3 rounded-2xl font-bold text-sm text-red-500" style={{ background: 'rgba(255,255,255,0.6)', border: '1px solid rgba(0,0,0,0.06)' }}>
            {t('신고하기', 'Report')}
          </button>
        </>
      )}
      <button onClick={onClose} className="w-full py-2 text-xs font-bold text-zinc-400">{t('건너뛰기', 'Skip')}</button>
    </Sheet>
  );
}
