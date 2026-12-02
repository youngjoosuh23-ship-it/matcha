// 프로필 "내 모임" 탭: 내가 연 모임·번개 목록. 누르면 기존 상세 화면(수정·취소·삭제)을 연다.
import { useEffect, useState } from 'react';
import { CalendarDays, Zap, Users, Trash2 } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { subscribeToMyMeetups, subscribeToMyEvents, confirmedIds, waitlistIds, deleteMeetup, deleteEvent } from '../lib/firebase';
import { cardBg } from '../design/tokens';
import { formatMeetupTime } from '../lib/utils';
import { useLanguage } from '../lib/i18n';
import MeetupPanel from './MeetupPanel';
import EventPanel from './EventPanel';
import type { Event, Meetup, UserProfile } from '../types';

export default function HostedTab({ profile }: { profile: UserProfile }) {
  const { lang, t } = useLanguage();
  const [meetups, setMeetups] = useState<Meetup[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [openId, setOpenId] = useState<string | null>(null); // 구독 중인 최신 문서를 상세 화면에 넘김
  useEffect(() => subscribeToMyMeetups(profile.uid, setMeetups), [profile.uid]);
  useEffect(() => subscribeToMyEvents(profile.uid, setEvents), [profile.uid]);

  const openMeetup = meetups.find(m => m.id === openId);
  const openEvent = events.find(e => e.id === openId);
  const row = 'flex items-center gap-1 pr-2 rounded-2xl border border-white/60';
  const open = 'flex-1 min-w-0 flex items-center gap-3 p-4 text-left';

  // 삭제하면 참가자 화면에서도 바로 사라짐. 되돌릴 수 없어서 한 번 묻는다
  const remove = async (kind: 'meetup' | 'bolt', id: string, title: string, others: number) => {
    const warn = others > 0 ? t(`\n참가자 ${others}명의 화면에서도 사라져요.`, `\nIt also disappears for ${others} participant(s).`) : '';
    if (!confirm(t(`"${title}"을(를) 삭제할까요?`, `Delete "${title}"?`) + warn)) return;
    try { await (kind === 'meetup' ? deleteMeetup(id) : deleteEvent(id)); }
    catch (e) { console.error('delete:', e); alert(t('삭제하지 못했어요. 다시 시도해 주세요.', "Couldn't delete. Please try again.")); }
  };
  const trash = (onClick: () => void) => (
    <button onClick={onClick} aria-label={t('삭제', 'Delete')} className="p-2 text-zinc-300 hover:text-red-500 shrink-0">
      <Trash2 className="w-4 h-4" />
    </button>
  );

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
      <section className="space-y-2">
        <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">{t('진행 중인 번개', 'Live bolts')}</p>
        {events.length === 0 && <p className="text-sm text-zinc-400 px-1">{t('열어 둔 번개가 없어요', 'No open bolts')}</p>}
        {events.map(e => (
          <div key={e.id} className={row} style={cardBg}>
            <button onClick={() => setOpenId(e.id)} className={open}>
              <Zap className="w-5 h-5 text-[#caa01e] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-zinc-800 truncate">{e.title}</p>
                <p className="text-xs text-zinc-500 truncate">{e.locationName} · {t(`${e.attendees.length}명`, `${e.attendees.length} joined`)}</p>
              </div>
            </button>
            {trash(() => remove('bolt', e.id, e.title, e.attendees.length - 1))}
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">{t('예정된 모임', 'Upcoming meetups')}</p>
        {meetups.length === 0 && <p className="text-sm text-zinc-400 px-1">{t('예정된 모임이 없어요', 'No upcoming meetups')}</p>}
        {meetups.map(m => {
          const waiting = waitlistIds(m).length;
          return (
            <div key={m.id} className={row} style={cardBg}>
              <button onClick={() => setOpenId(m.id)} className={open}>
                <CalendarDays className="w-5 h-5 text-[#2d5a1b] shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-zinc-800 truncate">{m.title}</p>
                  <p className="text-xs text-zinc-500 truncate">{formatMeetupTime(m.startAt, lang)} · {m.placeName}</p>
                </div>
                <span className="flex items-center gap-1 text-xs font-bold text-zinc-600 shrink-0">
                  <Users className="w-3.5 h-3.5" />{confirmedIds(m).length}/{m.capacity}{waiting > 0 && ` +${waiting}`}
                </span>
              </button>
              {trash(() => remove('meetup', m.id, m.title, m.participantIds.length - 1))}
            </div>
          );
        })}
      </section>

      <AnimatePresence>
        {openMeetup && <MeetupPanel meetup={openMeetup} myProfile={profile} onClose={() => setOpenId(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {openEvent && (
          <>
            <div className="fixed inset-0 z-[55]" onClick={() => setOpenId(null)} />
            <EventPanel event={openEvent} myProfile={profile} canJoin={false} fixed onClose={() => setOpenId(null)} />
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
