// Выделен ли сейчас текст внутри этого элемента (сообщения): тогда правый клик должен показать
// обычное меню браузера («Копировать»), а не наше.
export function hasTextSelectionIn(element) {
    const selection = window.getSelection?.();
    if (!element || !selection || selection.isCollapsed || !selection.toString().trim()) return false;
    return element.contains(selection.anchorNode) || element.contains(selection.focusNode);
}

// Выделено ли вообще что-то с текстом: двойной щелчок по слову не должен превращаться в ответ.
export function hasAnyTextSelection() {
    const selection = window.getSelection?.();
    return Boolean(selection && !selection.isCollapsed && selection.toString().trim());
}
