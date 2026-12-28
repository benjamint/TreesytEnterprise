'use client';
import { ArrowDown, ArrowUp, ChevronLeft, ImagePlus, Link2, Plus, Star, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { readPhoto } from '@/lib/browser';
import { fromMinutes, fromPrice, longestWindow, uniqueSlug } from '@/lib/engine';
import { HAIR, HAIR_CODES, duration, money } from '@/lib/format';
import { attempt, useStudio } from '@/lib/studio-store';
import type { Category, HairCode, Option, Pattern, Style } from '@/lib/types';
import { StyleImage } from './braid-art';
import { PageTitle } from './studio-shell';
import { Button, ButtonLink, Dialog, Empty, IconButton, NumberField, Select, TextArea, TextField, Toggle, cx } from './ui';

const newId = () => crypto.randomUUID();
const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); toast.success('Link copied'); } catch { toast.error('Could not copy the link.'); } };

export function StylesPage() {
  const { styles, categories, addOns, settings, saveStyle, moveStyle, saveCategories, saveAddOns } = useStudio();
  const [tab, setTab] = useState<'styles' | 'categories' | 'extras'>('styles');
  const [cat, setCat] = useState('');
  const shown = styles.filter((s) => !cat || s.categoryId === cat);
  return (
    <>
      <PageTitle title="Styles"><ButtonLink href="/studio/styles/new"><Plus size={18} />Add a style</ButtonLink></PageTitle>
      <div className="mb-6 flex gap-6 border-b" role="group" aria-label="Section">
        {([['styles', 'Menu'], ['categories', 'Categories'], ['extras', 'Extras']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className="-mb-px min-h-11 border-b-2 border-transparent font-semibold text-soft aria-pressed:border-wine aria-pressed:text-ink">{l}</button>)}
      </div>
      {tab === 'styles' && (
        <>
          <div className="mb-4 max-w-xs"><Select label="Category" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
          {!shown.length && <Empty title="No styles here yet"><ButtonLink href="/studio/styles/new" className="mt-4">Add a style</ButtonLink></Empty>}
          <ul>
            {shown.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3">
                <Link href={`/studio/styles/${s.id}`} className="group flex min-w-0 flex-1 basis-60 items-center gap-4">
                  <span className={cx('size-16 shrink-0 overflow-hidden rounded-xl', !s.live && 'opacity-40')}><StyleImage style={s} className="size-full" /></span>
                  <span className="min-w-0"><span className="flex items-center gap-1.5 font-semibold group-hover:text-wine">{s.name}{s.featured && <Star size={14} className="fill-honey text-honey" aria-label="Featured" />}</span><span className="block text-sm text-soft">{categories.find((c) => c.id === s.categoryId)?.name ?? 'No category'}, from {money(fromPrice(s), settings.currency)}, {duration(fromMinutes(s))}</span></span>
                </Link>
                <div className="ml-auto flex items-center gap-1">
                  {!cat && <><IconButton label={`Move ${s.name} up`} disabled={s === styles[0]} onClick={() => void attempt(() => moveStyle(s.id, -1))}><ArrowUp size={18} /></IconButton><IconButton label={`Move ${s.name} down`} disabled={s === styles.at(-1)} onClick={() => void attempt(() => moveStyle(s.id, 1))}><ArrowDown size={18} /></IconButton></>}
                  <IconButton label={`Copy link to ${s.name}`} onClick={() => copy(`${window.location.origin}/styles/${s.slug}`)}><Link2 size={18} /></IconButton>
                  <Button size="sm" variant="secondary" className="w-20" aria-label={`${s.live ? 'Hide' : 'Show'} ${s.name}`} onClick={() => attempt(() => saveStyle({ ...s, live: !s.live }))}>{s.live ? 'Hide' : 'Show'}</Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {tab === 'categories' && <CategoryEditor key="c" initial={categories} styles={styles} onSave={saveCategories} />}
      {tab === 'extras' && <ExtrasEditor initial={addOns} onSave={saveAddOns} />}
    </>
  );
}

function CategoryEditor({ initial, styles, onSave }: { initial: Category[]; styles: Style[]; onSave: (c: Category[]) => Promise<void> }) {
  const [list, setList] = useState(initial);
  const edit = (id: string, p: Partial<Category>) => setList(list.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const save = async () => {
    if (list.some((c) => !c.name.trim())) { toast.error('Give every category a name.'); return; }
    const done: Category[] = [];
    for (const c of list) done.push({ ...c, name: c.name.trim(), slug: c.slug || uniqueSlug(c.name, [...list, ...done].map((x) => x.slug)) });
    if (!await attempt(() => onSave(done))) return;
    setList(done); toast.success('Categories saved');
  };
  return (
    <div className="max-w-3xl space-y-4">
      {list.map((c) => {
        const used = styles.filter((s) => s.categoryId === c.id).length;
        return (
          <div key={c.id} className="grid items-end gap-3 border-b pb-4 sm:grid-cols-[1fr_1.7fr_auto]">
            <TextField label="Name" value={c.name} onChange={(e) => edit(c.id, { name: e.target.value })} /><TextField label="Short description" value={c.blurb} onChange={(e) => edit(c.id, { blurb: e.target.value })} />
            <div className="sm:col-start-1"><TextField label="Name in Hungarian" lang="hu" value={c.hu?.name ?? ''} onChange={(e) => edit(c.id, { hu: { ...c.hu, name: e.target.value } })} /></div><div><TextField label="Description in Hungarian" lang="hu" value={c.hu?.blurb ?? ''} onChange={(e) => edit(c.id, { hu: { ...c.hu, blurb: e.target.value } })} /></div>
            <Button variant="ghost" disabled={used > 0} title={used ? 'Move its styles to another category first' : undefined} onClick={() => setList(list.filter((x) => x.id !== c.id))}>{used ? `${used} ${used === 1 ? 'style' : 'styles'}` : <><Trash2 size={17} />Remove</>}</Button>
          </div>
        );
      })}
      <div className="flex gap-2"><Button onClick={save}>Save categories</Button><Button variant="secondary" onClick={() => setList([...list, { id: newId(), slug: '', name: '', blurb: '' }])}><Plus size={18} />Add category</Button></div>
    </div>
  );
}

function OptionRows({ list, onChange, currency, noun }: { list: Option[]; onChange: (l: Option[]) => void; currency: string; noun: string }) {
  const edit = (id: string, p: Partial<Option>) => onChange(list.map((o) => (o.id === id ? { ...o, ...p } : o)));
  return (
    <div className="space-y-3">
      {list.map((o, i) => (
        <div key={o.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 border-b pb-3 sm:grid-cols-[1.3fr_1.3fr_1fr_1fr_auto]">
          <div className="col-span-3 sm:col-span-1"><TextField label={`${noun} ${i + 1}`} value={o.name} onChange={(e) => edit(o.id, { name: e.target.value })} /></div>
          <div className="col-span-3 sm:col-span-1"><TextField label="In Hungarian" lang="hu" value={o.hu?.name ?? ''} onChange={(e) => edit(o.id, { hu: { name: e.target.value } })} /></div>
          <NumberField label={`Adds (${currency})`} value={o.price} onValue={(price) => edit(o.id, { price })} /><NumberField label="Adds minutes" step={15} value={o.minutes} onValue={(minutes) => edit(o.id, { minutes })} />
          <IconButton label={`Remove ${o.name || noun}`} className="mb-0.5" onClick={() => onChange(list.filter((x) => x.id !== o.id))}><Trash2 size={18} /></IconButton>
        </div>
      ))}
      <Button size="sm" variant="secondary" onClick={() => onChange([...list, { id: newId(), name: '', price: 0, minutes: 0 }])}><Plus size={16} />Add {noun.toLowerCase()}</Button>
    </div>
  );
}

function ExtrasEditor({ initial, onSave }: { initial: Option[]; onSave: (o: Option[]) => Promise<void> }) {
  const [list, setList] = useState(initial);
  const currency = useStudio((s) => s.settings.currency);
  return (
    <div className="max-w-3xl"><p className="mb-5 text-soft">Extras are shared across the menu. Choose which ones each style offers on its own page.</p>
      <OptionRows noun="Extra" list={list} onChange={setList} currency={currency} />
      <Button className="mt-6" onClick={async () => { if (list.some((o) => !o.name.trim())) { toast.error('Give every extra a name.'); return; } if (await attempt(() => onSave(list))) toast.success('Extras saved'); }}>Save extras</Button></div>
  );
}

const blank = (categoryId: string, addOnIds: string[]): Style => ({
  id: newId(), slug: '', name: '', categoryId, summary: '', description: '', basePrice: 0, baseMinutes: 180,
  sizes: [{ id: newId(), name: 'Medium', price: 0, minutes: 0, hu: { name: 'Közepes' } }], lengths: [{ id: newId(), name: 'Mid-back', price: 0, minutes: 0, hu: { name: 'Hát közepéig érő' } }],
  addOnIds, hairIncluded: true, prep: 'Come with hair washed, fully dry, detangled and free of heavy oils.', hu: { prep: 'Mosott, teljesen száraz, kifésült és nehéz olajoktól mentes hajjal gyere.' }, photos: [], pattern: 'knotless', tone: '1B', live: true, featured: false,
});

export function StyleEditor({ id }: { id: string }) {
  const { styles, categories, addOns } = useStudio();
  const [fresh] = useState(() => blank(categories[0]?.id ?? '', addOns.map((a) => a.id)));
  const existing = styles.find((s) => s.id === id);
  if (id !== 'new' && !existing) return <Empty title="This style was deleted"><ButtonLink href="/studio/styles" className="mt-4">Back to styles</ButtonLink></Empty>;
  return <Editor key={id} initial={existing ?? fresh} isNew={!existing} />;
}

const PATTERNS: [Pattern, string][] = [['knotless', 'Knotless'], ['box', 'Box braids'], ['boho', 'Boho'], ['cornrows', 'Cornrows'], ['fulani', 'Fulani'], ['twists', 'Twists'], ['locs', 'Locs'], ['beads', 'Beaded']];

function Editor({ initial, isNew }: { initial: Style; isNew: boolean }) {
  const { categories, addOns, settings, availability, saveStyle, deleteStyle } = useStudio();
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const dirty = s !== initial;
  const set = (p: Partial<Style>) => setS((x) => ({ ...x, ...p }));
  const setHu = (p: NonNullable<Style['hu']>) => setS((x) => ({ ...x, hu: { ...x.hu, ...p } }));
  const longest = s.baseMinutes + Math.max(0, ...s.sizes.map((o) => o.minutes)) + Math.max(0, ...s.lengths.map((o) => o.minutes));
  const open = longestWindow(availability);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const errors = {
    name: s.name.trim() ? '' : 'Give the style a name.',
    price: fromPrice(s) > 0 ? '' : 'Set a starting price.',
    time: s.baseMinutes >= 15 ? '' : 'Set at least 15 minutes.',
    options: [...s.sizes, ...s.lengths].every((o) => o.name.trim()) ? '' : 'Give every size and length a name.',
    category: categories.some((c) => c.id === s.categoryId) ? '' : 'Choose a category.',
  };
  const save = async () => {
    const first = Object.values(errors).find(Boolean);
    if (first) { setTried(true); toast.error(first); return; }
    if (!await attempt(() => saveStyle({ ...s, name: s.name.trim() }))) return;
    toast.success(isNew ? 'Style added' : 'Style saved');
    router.push('/studio/styles');
  };
  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    for (const f of files) try { const p = await readPhoto(f); setS((x) => ({ ...x, photos: [...x.photos, p] })); } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };
  const H = 'mb-4 text-2xl';

  return (
    <div className="max-w-4xl">
      <Link href="/studio/styles" onClick={(e) => { if (dirty && !window.confirm('Leave without saving your changes?')) e.preventDefault(); }} className="mb-3 inline-flex min-h-11 items-center gap-1 font-medium text-soft hover:text-ink"><ChevronLeft size={18} />Styles</Link>
      <PageTitle title={isNew ? 'Add a style' : initial.name} />
      <div className="space-y-12">
        <section>
          <h2 className={H}>Photos</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {s.photos.map((p, i) => (
              <div key={i} className="relative">
                <img src={p} alt={`Photo ${i + 1}`} className="aspect-[4/5] w-full rounded-xl object-cover" />
                <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => set({ photos: s.photos.filter((_, k) => k !== i) })} className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-full bg-paper"><Trash2 size={16} /></button>
                {i === 0 ? <span className="absolute bottom-1.5 left-1.5 rounded-full bg-paper px-2.5 py-1 text-xs font-semibold">Cover</span> : <button type="button" onClick={() => set({ photos: [p, ...s.photos.filter((_, k) => k !== i)] })} className="absolute bottom-1.5 left-1.5 rounded-full bg-paper px-2.5 py-1.5 text-xs font-semibold">Make cover</button>}
              </div>
            ))}
            <label className="flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/30 text-center text-sm font-semibold hover:border-wine has-focus-visible:outline-2 has-focus-visible:outline-wine"><ImagePlus />{busy ? 'Adding…' : 'Add photos'}<input type="file" accept="image/*" multiple disabled={busy} className="sr-only" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} /></label>
          </div>
          {!s.photos.length && (
            <div className="mt-5 grid items-end gap-4 sm:grid-cols-[7rem_1fr_1fr]"><StyleImage style={s} className="aspect-[4/5] w-28 rounded-xl" /><Select label="Illustration until you add photos" value={s.pattern} onChange={(e) => set({ pattern: e.target.value as Pattern })}>{PATTERNS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select><Select label="Usual hair color" value={s.tone} onChange={(e) => set({ tone: e.target.value as HairCode })}>{HAIR_CODES.map((k) => <option key={k} value={k}>{HAIR[k].name} ({k})</option>)}</Select></div>
          )}
        </section>
        <section className="space-y-5">
          <h2 className={H}>About the style</h2>
          <div className="grid gap-5 sm:grid-cols-2"><TextField label="Name" value={s.name} onChange={(e) => set({ name: e.target.value })} error={tried && errors.name ? errors.name : undefined} />
            <Select label="Category" value={s.categoryId} onChange={(e) => set({ categoryId: e.target.value })} error={tried && errors.category ? errors.category : undefined}>{!categories.some((c) => c.id === s.categoryId) && <option value={s.categoryId}>Choose one</option>}{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
          <TextField label="One-line summary" hint="Used in search and when a link is shared." maxLength={120} value={s.summary} onChange={(e) => set({ summary: e.target.value })} />
          <TextArea label="Description" value={s.description} onChange={(e) => set({ description: e.target.value })} />
          <TextArea label="How to come prepared" rows={3} value={s.prep} onChange={(e) => set({ prep: e.target.value })} />
          <Toggle label="Hair included" hint="Braiding hair is part of the price." checked={s.hairIncluded} onChange={(hairIncluded) => set({ hairIncluded })} />
          {!s.hairIncluded && <TextField label="Hair the client needs to bring" placeholder="5 to 6 packs of pre-stretched hair" hint="Finishes the sentence “You'll need …”" value={s.hairNote ?? ''} onChange={(e) => set({ hairNote: e.target.value })} />}
        </section>
        <section className="space-y-5">
          <h2 className={H}>In Hungarian</h2>
          <p className="-mt-3 text-soft">Anything left blank shows in English on the Hungarian site.</p>
          <TextField label="Name in Hungarian" lang="hu" value={s.hu?.name ?? ''} onChange={(e) => setHu({ name: e.target.value })} />
          <TextField label="Summary in Hungarian" lang="hu" maxLength={120} value={s.hu?.summary ?? ''} onChange={(e) => setHu({ summary: e.target.value })} />
          <TextArea label="Description in Hungarian" lang="hu" value={s.hu?.description ?? ''} onChange={(e) => setHu({ description: e.target.value })} />
          <TextArea label="Preparation in Hungarian" lang="hu" rows={3} value={s.hu?.prep ?? ''} onChange={(e) => setHu({ prep: e.target.value })} />
          {!s.hairIncluded && <TextField label="Hair to bring in Hungarian" lang="hu" placeholder="5–6 csomag póthaj" value={s.hu?.hairNote ?? ''} onChange={(e) => setHu({ hairNote: e.target.value })} />}
        </section>
        <section>
          <h2 className={H}>Price and time</h2>
          <div className="grid max-w-lg gap-5 sm:grid-cols-2"><NumberField label={`Starting price (${settings.currency})`} value={s.basePrice} onValue={(basePrice) => set({ basePrice })} error={tried && errors.price ? errors.price : undefined} /><NumberField label="Starting time (minutes)" hint={duration(s.baseMinutes)} step={15} value={s.baseMinutes} onValue={(baseMinutes) => set({ baseMinutes })} error={tried && errors.time ? errors.time : undefined} /></div>
          <h3 className="mb-3 mt-8 text-lg">Sizes</h3><OptionRows noun="Size" list={s.sizes} onChange={(sizes) => set({ sizes })} currency={settings.currency} />
          <h3 className="mb-3 mt-8 text-lg">Lengths</h3><OptionRows noun="Length" list={s.lengths} onChange={(lengths) => set({ lengths })} currency={settings.currency} />
          <p className={cx('mt-6 rounded-2xl p-4', longest > open ? 'bg-honey-pale' : 'bg-mist')}>Clients see “from {money(fromPrice(s), settings.currency)}”. The longest version takes {duration(longest)}{longest > open ? `, which is longer than your longest open day (${duration(open)}), so nobody can book it. Extend your hours or shorten the time.` : '.'}</p>
        </section>
        {addOns.length > 0 && <section><h2 className={H}>Extras offered</h2><div className="grid gap-x-8 sm:grid-cols-2">{addOns.map((a) => <Toggle key={a.id} label={a.name} checked={s.addOnIds.includes(a.id)} onChange={(on) => set({ addOnIds: on ? [...s.addOnIds, a.id] : s.addOnIds.filter((x) => x !== a.id) })} />)}</div></section>}
        <section><h2 className={H}>Visibility</h2><Toggle label="Show on the booking site" checked={s.live} onChange={(live) => set({ live })} /><Toggle label="Feature on the home page" checked={s.featured} onChange={(featured) => set({ featured })} /></section>
      </div>
      <div className="sticky bottom-15 z-20 mt-10 flex items-center gap-2 border-t bg-paper py-4 md:bottom-0">
        <Button onClick={save} disabled={busy || (!dirty && !isNew)}>{isNew ? 'Add style' : 'Save changes'}</Button>{!isNew && <Button variant="danger" className="ml-auto" onClick={() => setAsking(true)}><Trash2 size={17} />Delete</Button>}
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} title={`Delete ${initial.name}?`}><p className="text-soft">It comes off the menu and its link stops working. Existing bookings are kept. To take it down for a while, hide it instead.</p><div className="mt-6 flex gap-2"><Button variant="danger" onClick={async () => { if (!await attempt(() => deleteStyle(s.id))) return; toast.success('Style deleted'); router.push('/studio/styles'); }}>Delete style</Button><Button variant="ghost" onClick={() => setAsking(false)}>Keep it</Button></div></Dialog>
    </div>
  );
}
