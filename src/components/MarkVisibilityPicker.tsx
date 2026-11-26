import { Lock, Users, Check } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

export type ChatContact = { uid: string; name: string; photo: string };

interface Props {
  share: boolean;                 // false = 나만 보기 (기본)
  sharedWith: string[];
  contacts: ChatContact[];
  onChange: (v: { share: boolean; sharedWith: string[] }) => void;
}

// 마킹 공개 범위: 나만 보기 / 공유하기(채팅 상대 중 고름). 지도의 마킹 폼과 마킹 패널이 같이 씀
export default function MarkVisibilityPicker({ share, sharedWith, contacts, onChange }: Props) {
  const { t } = useLanguage();
  const toggle = (uid: string) =>
    onChange({ share, sharedWith: sharedWith.includes(uid) ? sharedWith.filter(id => id !== uid) : [...sharedWith, uid] });
  const seg = (on: boolean) => on
    ? { background: '#1a2418', color: '#fff' }
    : { background: 'transparent', color: '#71717a' };

  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-zinc-400">{t('공개 범위', 'Visibility')}</p>
      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl" style={{ background: 'rgba(255,255,255,0.65)', border: '1px solid rgba(0,0,0,0.08)' }}>
        <button type="button" onClick={() => onChange({ share: false, sharedWith })} aria-pressed={!share}
          className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all" style={seg(!share)}>
          <Lock className="w-3.5 h-3.5" />{t('나만 보기', 'Only me')}
        </button>
        <button type="button" onClick={() => onChange({ share: true, sharedWith })} aria-pressed={share}
          className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all" style={seg(share)}>
          <Users className="w-3.5 h-3.5" />{t('공유하기', 'Share')}
        </button>
      </div>
      {share && (contacts.length === 0 ? (
        <p className="text-xs text-zinc-400 px-1">{t('채팅 상대가 있어야 공유할 수 있어요.', 'You need a chat contact to share.')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {contacts.map(c => {
            const on = sharedWith.includes(c.uid);
            return (
              <button key={c.uid} type="button" onClick={() => toggle(c.uid)} aria-pressed={on}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all"
                style={on
                  ? { background: 'rgba(143,181,112,0.2)', border: '1.5px solid rgba(143,181,112,0.5)', color: '#2d5a1b' }
                  : { background: 'rgba(255,255,255,0.65)', border: '1px solid rgba(0,0,0,0.08)', color: '#71717a' }}>
                <img src={c.photo} alt="" className="w-4 h-4 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
                {c.name}
                {on && <Check className="w-3 h-3" />}
              </button>
            );
          })}
        </div>
      ))}
      {share && contacts.length > 0 && sharedWith.length === 0 && (
        <p className="text-xs text-[#a16207] px-1">{t('공유할 사람을 골라주세요.', 'Choose who to share with.')}</p>
      )}
    </div>
  );
}
