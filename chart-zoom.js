(function (root) {
  'use strict';

  const MIN_SCALE = 1;
  const MAX_SCALE = 3;
  const clamp = value => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  function createZoom({ viewport, stage, content, available = false, eventTarget = root }) {
    let scale = MIN_SCALE;
    let baseWidth = 0;
    let baseHeight = 0;
    let hasChart = Boolean(available);
    let destroyed = false;
    let gesture = null;
    let suppressClick = false;
    let suppressTimer = null;
    const pointers = new Map();
    const originalStyles = {
      viewportTouchAction: viewport.style.touchAction || '',
      contentWidth: content.style.width || '',
      contentTransform: content.style.transform || '',
      contentZoomed: content.dataset.zoomed,
      stageWidth: stage.style.width || '',
      stageHeight: stage.style.height || ''
    };

    function setScroll(left, top) {
      const maxLeft = Math.max(0, baseWidth * scale - viewport.clientWidth);
      const maxTop = Math.max(0, baseHeight * scale - viewport.clientHeight);
      viewport.scrollLeft = Math.min(maxLeft, Math.max(0, left));
      viewport.scrollTop = Math.min(maxTop, Math.max(0, top));
    }

    function dimensions() {
      content.style.width = '';
      content.style.transform = 'none';
      stage.style.width = '';
      stage.style.height = '';
      baseWidth = Math.max(viewport.clientWidth || 0, content.offsetWidth || 0);
      baseHeight = content.offsetHeight || 0;
      if (!baseWidth || !baseHeight) return;
      content.style.width = `${baseWidth}px`;
      stage.style.width = `${baseWidth * scale}px`;
      stage.style.height = `${baseHeight * scale}px`;
      content.style.transform = `scale(${scale})`;
    }

    function updateControls() {
      content.dataset.zoomed = String(scale > MIN_SCALE);
      viewport.style.touchAction = scale > MIN_SCALE ? 'none' : 'pan-x pan-y';
    }

    function setScale(next, focal) {
      if (destroyed || !hasChart) return;
      const previous = scale;
      const nextScale = clamp(next);
      if (nextScale === previous) return;
      const center = focal || { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
      if (!baseWidth || !baseHeight) dimensions();
      scale = nextScale;
      if (baseWidth && baseHeight) {
        stage.style.width = `${baseWidth * scale}px`;
        stage.style.height = `${baseHeight * scale}px`;
        content.style.transform = `scale(${scale})`;
        if (scale === MIN_SCALE) setScroll(0, 0);
        else setScroll(((viewport.scrollLeft + center.x) / previous) * scale - center.x,
          ((viewport.scrollTop + center.y) / previous) * scale - center.y);
      }
      updateControls();
    }

    function resetScale() {
      if (destroyed) return;
      scale = MIN_SCALE;
      dimensions();
      setScroll(0, 0);
      updateControls();
    }

    function refresh() {
      if (destroyed) return;
      dimensions();
      updateControls();
    }

    function setAvailable(value) {
      if (destroyed) return;
      hasChart = Boolean(value);
      if (!hasChart) resetScale();
      else updateControls();
    }

    function preventNextClick() {
      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(() => { suppressClick = false; }, 700);
      suppressTimer?.unref?.();
    }

    function clearClickSuppression() {
      suppressClick = false;
      clearTimeout(suppressTimer);
      suppressTimer = null;
    }

    function capture(pointerId) {
      try { viewport.setPointerCapture?.(pointerId); } catch { /* Pointer capture may be unavailable after cancellation. */ }
    }

    function localPoint(event) {
      const rect = viewport.getBoundingClientRect();
      return { x: event.clientX - rect.left - (viewport.clientLeft || 0), y: event.clientY - rect.top - (viewport.clientTop || 0) };
    }

    function beginPinch() {
      const [first, second] = [...pointers.values()];
      const center = midpoint(first.point, second.point);
      gesture = { type: 'pinch', startDistance: Math.max(1, distance(first.point, second.point)), startScale: scale, center };
      preventNextClick();
      capture(first.id); capture(second.id);
    }

    function onPointerDown(event) {
      if (destroyed || !hasChart) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!pointers.size) clearClickSuppression();
      const point = localPoint(event);
      pointers.set(event.pointerId, { id: event.pointerId, point, start: point });
      if (pointers.size === 2) beginPinch();
      else if (pointers.size === 1 && scale > MIN_SCALE) {
        gesture = { type: 'pan', pointerId: event.pointerId, start: point, scrollLeft: viewport.scrollLeft, scrollTop: viewport.scrollTop, moved: false };
        capture(event.pointerId);
      }
    }

    function onPointerMove(event) {
      const pointer = pointers.get(event.pointerId);
      if (!pointer) return;
      pointer.point = localPoint(event);
      if (gesture?.type === 'pinch' && pointers.size >= 2) {
        const [first, second] = [...pointers.values()];
        const center = midpoint(first.point, second.point);
        const next = clamp(gesture.startScale * distance(first.point, second.point) / gesture.startDistance);
        if (Math.abs(next - gesture.startScale) > 0.01 || distance(center, gesture.center) > 6) preventNextClick();
        const oldCenter = gesture.center;
        setScale(next, oldCenter);
        if (scale > MIN_SCALE) setScroll(viewport.scrollLeft + oldCenter.x - center.x, viewport.scrollTop + oldCenter.y - center.y);
        gesture.center = center;
        gesture.startScale = scale;
        gesture.startDistance = Math.max(1, distance(first.point, second.point));
        return;
      }
      if (gesture?.type === 'pan' && gesture.pointerId === event.pointerId) {
        const dx = pointer.point.x - gesture.start.x;
        const dy = pointer.point.y - gesture.start.y;
        if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
        gesture.moved = true;
        preventNextClick();
        setScroll(gesture.scrollLeft - dx, gesture.scrollTop - dy);
      }
    }

    function finishPointer(event) {
      pointers.delete(event.pointerId);
      if (gesture?.type === 'pinch') {
        if (pointers.size === 1) {
          const remaining = [...pointers.values()][0];
          gesture = { type: 'pan', pointerId: remaining.id, start: remaining.point, scrollLeft: viewport.scrollLeft, scrollTop: viewport.scrollTop, moved: true };
        } else if (!pointers.size) gesture = null;
      } else if (!pointers.size) gesture = null;
    }

    function cancelPointers() {
      pointers.forEach((_, pointerId) => {
        try { viewport.releasePointerCapture?.(pointerId); } catch { /* Canceled pointers may already have released capture. */ }
      });
      pointers.clear();
      gesture = null;
      clearClickSuppression();
    }

    function onClick(event) {
      if (!suppressClick || event.detail === 0) return;
      clearClickSuppression();
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    function onKeyDown(event) {
      if (destroyed || !hasChart) return;
      if (event.key === '+' || event.key === '=' || event.key === 'Add') {
        event.preventDefault(); setScale(scale + 0.25);
      } else if (event.key === '-' || event.key === '_' || event.key === 'Subtract') {
        event.preventDefault(); setScale(scale - 0.25);
      }
    }

    const onResize = () => refresh();
    viewport.addEventListener('pointerdown', onPointerDown);
    viewport.addEventListener('pointermove', onPointerMove);
    viewport.addEventListener('pointerup', finishPointer);
    viewport.addEventListener('pointercancel', cancelPointers);
    viewport.addEventListener('lostpointercapture', finishPointer);
    viewport.addEventListener('click', onClick, true);
    viewport.addEventListener('keydown', onKeyDown);
    eventTarget.addEventListener?.('resize', onResize, { passive: true });
    refresh();

    return Object.freeze({
      get scale() { return scale; },
      reset: resetScale,
      setAvailable,
      refresh,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearTimeout(suppressTimer);
        pointers.forEach((_, pointerId) => {
          try { viewport.releasePointerCapture?.(pointerId); } catch { /* Captures may already have been released. */ }
        });
        pointers.clear(); gesture = null; suppressClick = false;
        viewport.removeEventListener('pointerdown', onPointerDown);
        viewport.removeEventListener('pointermove', onPointerMove);
        viewport.removeEventListener('pointerup', finishPointer);
        viewport.removeEventListener('pointercancel', cancelPointers);
        viewport.removeEventListener('lostpointercapture', finishPointer);
        viewport.removeEventListener('click', onClick, true);
        viewport.removeEventListener('keydown', onKeyDown);
        eventTarget.removeEventListener?.('resize', onResize);
        viewport.style.touchAction = originalStyles.viewportTouchAction;
        content.style.width = originalStyles.contentWidth;
        content.style.transform = originalStyles.contentTransform;
        if (originalStyles.contentZoomed === undefined) delete content.dataset.zoomed;
        else content.dataset.zoomed = originalStyles.contentZoomed;
        stage.style.width = originalStyles.stageWidth;
        stage.style.height = originalStyles.stageHeight;
      }
    });
  }

  const api = { MIN_SCALE, MAX_SCALE, createZoom };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChartZoom = api;
})(globalThis);
