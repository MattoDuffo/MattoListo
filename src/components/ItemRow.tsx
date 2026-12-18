import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { oneLine, useAutoGrow } from '../lib/autogrow';
import { formatDay, useToday } from '../lib/date';
import type { Item } from '../lib/types';

interface Props {
  item: Item;
  accent: string;
  selectMode: boolean;
  selected: boolean;
  expanded: boolean;
  onToggleSelect: () => void;
  onToggleDone: () => void;
  onChange: (patch: Partial<Pick<Item, 'title' | 'notes' | 'dueAt'>>) => void;
  onDelete: () => void;
  swipeOpen: boolean;
  onSwipeOpen: (open: boolean) => void;
  onExpand: () => void;
  onCollapse: () => void;
  onEnter: () => void;
  dragging: boolean;
  onDragStart: (e: PointerEvent) => void;
  onNudge: (delta: number) => void;
}

export function ItemRow({
  item,
  accent,
  selectMode,
  selected,
  expanded,
  onToggleSelect,
  onToggleDone,
  onChange,
  onDelete,
  swipeOpen,
  onSwipeOpen,
  onExpand,
  onCollapse,
  onEnter,
  dragging,
  onDragStart,
  onNudge,
}: Props) {
  const notes = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const today = useToday();

  useAutoGrow(notes, `${expanded}${item.notes}`);
  useAutoGrow(title, item.title);

  // ---- swipe left to reveal Delete ----
  const wrap = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    base: number;
    swiping: boolean;
  } | null>(null);
  const justSwiped = useRef(false);
  const [dragX, setDragX] = useState<number | null>(null);
  // Width the row slides away by once Delete is chosen.
  const [removing, setRemoving] = useState<number | null>(null);

  const width = () => wrap.current?.offsetWidth ?? 320;
  const offset = removing !== null ? -removing : (dragX ?? (swipeOpen ? -ACTION_WIDTH : 0));

  // Tapping anywhere outside an open row slides it shut.
  useEffect(() => {
    if (!swipeOpen) return;
    const close = (e: globalThis.PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) onSwipeOpen(false);
    };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [swipeOpen, onSwipeOpen]);

  const remove = () => {
    if (removing !== null) return;
    setRemoving(width());
    setTimeout(onDelete, 220);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // A swipe ended by touch fires no click, so forget it on the next press.
    justSwiped.current = false;
    if (selectMode || removing !== null || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('.drag-handle, .swipe-delete')) return;
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: offset,
      swiping: false,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        gesture.current = null; // a vertical scroll, not a swipe
        return;
      }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      g.swiping = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      (document.activeElement as HTMLElement | null)?.blur();
    }
    setDragX(Math.min(0, Math.max(-width(), g.base + dx)));
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== e.pointerId || !g.swiping) return;
    justSwiped.current = true;
    const x = dragX ?? g.base;
    setDragX(null);
    if (x < -width() * 0.6)
      remove(); // a long swipe deletes straight away
    else onSwipeOpen(x < -ACTION_WIDTH / 2);
  };

  const onPointerCancel = () => {
    gesture.current = null;
    setDragX(null);
  };

  const overdue = !item.done && item.dueAt !== null && item.dueAt.slice(0, 10) < today;
  // Notes and the date only stay on screen when they hold something; while
  // the reminder is being edited they are offered as empty fields.
  const showNotes = expanded || item.notes.trim() !== '';
  const showDue = expanded || item.dueAt !== null;

  return (
    <div
      ref={wrap}
      className={`item-swipe${offset !== 0 ? ' swiping' : ''}${removing !== null ? ' removing' : ''}`}
      data-item-id={item.id}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      // Tapping a blank part of the row, a label or a button keeps the
      // cursor where it is, so editing does not end by accident.
      onMouseDown={(e) => {
        if (expanded && !(e.target as HTMLElement).closest('input, textarea')) e.preventDefault();
      }}
      // Once focus has left the reminder, fold away its empty fields.
      onBlur={() => {
        setTimeout(() => {
          if (!wrap.current?.contains(document.activeElement)) onCollapse();
        });
      }}
      onClickCapture={(e) => {
        // The click that ends a swipe, or a tap on an open row, must not
        // toggle the reminder or start editing it.
        if (justSwiped.current) {
          justSwiped.current = false;
          e.stopPropagation();
          e.preventDefault();
        } else if (swipeOpen && !(e.target as HTMLElement).closest('.swipe-delete')) {
          e.stopPropagation();
          e.preventDefault();
          onSwipeOpen(false);
        }
      }}
    >
      {!selectMode && (
        <button
          className="swipe-delete"
          style={{
            width: -offset,
            transition: dragX !== null ? 'none' : undefined,
          }}
          aria-label="Delete reminder"
          tabIndex={swipeOpen ? 0 : -1}
          onClick={remove}
        >
          <span>Delete</span>
        </button>
      )}
      <div
        className={`item${item.done ? ' done' : ''}${selected ? ' selected' : ''}${dragging ? ' dragging' : ''}`}
        style={
          offset !== 0 || dragX !== null ? { transform: `translateX(${offset}px)` } : undefined
        }
        data-dragging-x={dragX !== null ? '' : undefined}
      >
        <button
          className="check"
          style={{ color: selectMode ? 'var(--c-blue)' : accent }}
          aria-label={
            selectMode
              ? 'Select reminder'
              : item.done
                ? 'Mark as not completed'
                : 'Mark as completed'
          }
          aria-pressed={selectMode ? selected : item.done}
          // Keep focus (and the on-screen keyboard) where it is, so the layout
          // does not jump under the finger and swallow the tap.
          onMouseDown={(e) => e.preventDefault()}
          onClick={selectMode ? onToggleSelect : onToggleDone}
        >
          <span
            className={`circle${(selectMode ? selected : item.done) ? ' on' : ''}${selectMode ? ' select-box' : ''}`}
            aria-hidden="true"
          />
        </button>

        <div className="item-body">
          <textarea
            ref={title}
            className="item-title"
            rows={1}
            value={item.title}
            onChange={(e) => onChange({ title: oneLine(e.target.value) })}
            onFocus={onExpand}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onEnter();
              }
              if (e.key === 'Backspace' && item.title === '' && item.notes === '') {
                e.preventDefault();
                onDelete();
              }
            }}
          />

          {showNotes && (
            <textarea
              ref={notes}
              className="item-notes"
              rows={1}
              placeholder="Notes"
              value={item.notes}
              onChange={(e) => onChange({ notes: e.target.value })}
              onFocus={onExpand}
            />
          )}

          {showDue && (
            <div className={`item-meta${overdue ? ' overdue' : ''}`}>
              <label>
                <span aria-hidden="true">📅</span>
                {expanded ? (
                  <input
                    type="date"
                    aria-label="Due date"
                    value={item.dueAt ? item.dueAt.slice(0, 10) : ''}
                    onChange={(e) => onChange({ dueAt: e.target.value || null })}
                  />
                ) : (
                  <span>{formatDay(item.dueAt!, today)}</span>
                )}
              </label>
              {expanded && item.dueAt !== null && (
                <button
                  className="clear-date"
                  aria-label="Remove due date"
                  onClick={() => onChange({ dueAt: null })}
                >
                  ✕
                </button>
              )}
            </div>
          )}
        </div>

        {!selectMode && (
          <>
            <button
              className="drag-handle"
              aria-label={`Reorder ${item.title || 'reminder'}`}
              onPointerDown={onDragStart}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  onNudge(-1);
                }
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  onNudge(1);
                }
              }}
            >
              <span aria-hidden="true">≡</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const ACTION_WIDTH = 88;
