// 명함함: 커피챗 상대가 보낸 명함. 채팅방이 만료돼도 남는다.
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { subscribeToCards, deleteCard } from '../lib/firebase';
import { linkedinUrl } from '../lib/identity';
import { cardBg } from '../design/tokens';
import { useLanguage } from '../lib/i18n';
import type { BusinessCard } from '../types';

export default function CardsTab({ uid }: { uid: string }) {
  const { t } = useLanguage();
  const [cards, setCards] = useState<BusinessCard[] | null>(null);
  useEffect(() => subscribeToCards(uid, setCards), [uid]);

  if (!cards) return <div className="flex-1" />;
  return (
    <div className="flex-1 overflow-y-auto px-6 py-6 space-y-3">
      {cards.length === 0 && (
        <p className="text-sm text-zinc-400 text-center pt-10 leading-relaxed whitespace-pre-line">
          {t('아직 받은 명함이 없어요.\n커피챗에서 명함을 주고받으면 여기에 남아요.', 'No cards yet.\nCards exchanged in coffee chats stay here.')}
        </p>
      )}
      {cards.map((c) => {
        const li = linkedinUrl(c.linkedin);
        return (
          <div key={c.fromUid} className="rounded-2xl border border-white/60 px-4 py-4 space-y-2" style={cardBg}>
            <div className="flex items-center gap-3">
              {c.photo
                ? <img src={c.photo} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
                : <div className="w-10 h-10 rounded-full shrink-0" style={{ background: '#8fb570' }} />}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-zinc-800 truncate">{c.name}</p>
                <p className="text-xs text-zinc-500 truncate">{[c.field, c.placeName].filter(Boolean).join(' · ')}</p>
              </div>
              <button
                onClick={() => confirm(t('이 명함을 지울까요?', 'Delete this card?')) && deleteCard(uid, c.fromUid)}
                className="p-2 text-zinc-300 hover:text-red-500 shrink-0" aria-label={t('삭제', 'Delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            {c.lookingFor && <p className="text-xs" style={{ color: '#2d5a1b' }}>{t('찾는 것', 'Looking for')}: {c.lookingFor}</p>}
            {(li || c.email) && (
              <div className="flex gap-2 flex-wrap">
                {li && <a href={li} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg text-xs font-bold text-white" style={{ background: '#0a66c2' }}>LinkedIn</a>}
                {c.email && <a href={`mailto:${encodeURIComponent(c.email)}`} className="px-2.5 py-1 rounded-lg text-xs font-bold text-zinc-700 border border-zinc-200 bg-white/70">{c.email}</a>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
