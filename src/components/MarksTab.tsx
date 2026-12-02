// 프로필 "내 마킹 루트" 탭: 지도의 📌 루트와 같은 순서(만든 순서)로 번호를 붙여 보여 주고 지울 수 있게.
import { useEffect, useMemo, useState } from 'react';
import { Trash2, Lock, Users } from 'lucide-react';
import { subscribeToMyMarks, deleteMark, markTime } from '../lib/firebase';
import { cardBg } from '../design/tokens';
import { formatMeetupTime } from '../lib/utils';
import { useLanguage } from '../lib/i18n';
import type { Mark } from '../types';

export default function MarksTab({ uid }: { uid: string }) {
  const { lang, t } = useLanguage();
  const [marks, setMarks] = useState<Mark[] | null>(null);
  useEffect(() => subscribeToMyMarks(uid, setMarks), [uid]);
  const route = useMemo(() => marks && [...marks].sort((a, b) => markTime(a) - markTime(b)), [marks]);

  if (!route) return <div className="flex-1" />;
  return (
    <div className="flex-1 overflow-y-auto px-6 py-6 space-y-2">
      {route.length === 0 && (
        <p className="text-sm text-zinc-400 text-center pt-10 whitespace-pre-line leading-relaxed">
          {t('아직 마킹이 없어요.\n지도에서 📌를 꽂으면 순서대로 루트가 돼요.', 'No marks yet.\nDrop 📌 pins on the map to build a route.')}
        </p>
      )}
      {route.map((m, i) => (
        <div key={m.id} className="flex items-center gap-3 p-4 rounded-2xl border border-white/60" style={cardBg}>
          <span className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black text-white shrink-0" style={{ background: '#4f7a34' }}>{i + 1}</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-zinc-800 truncate">{m.placeName}</p>
            <p className="text-xs text-zinc-500 truncate flex items-center gap-1">
              {m.visibility === 'shared'
                ? <><Users className="w-3 h-3 shrink-0" />{t(`${m.sharedWith.length}명과 공유`, `Shared with ${m.sharedWith.length}`)}</>
                : <><Lock className="w-3 h-3 shrink-0" />{t('나만 보기', 'Only me')}</>}
              {m.scheduledAt && <> · {formatMeetupTime(m.scheduledAt, lang)}</>}
            </p>
            {m.memo && <p className="text-xs text-zinc-400 truncate mt-0.5">{m.memo}</p>}
          </div>
          <button
            onClick={() => confirm(t(`"${m.placeName}" 마킹을 지울까요?`, `Delete mark "${m.placeName}"?`)) && deleteMark(m.id).catch((e) => console.error('deleteMark:', e))}
            aria-label={t('삭제', 'Delete')} className="p-2 text-zinc-300 hover:text-red-500 shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
