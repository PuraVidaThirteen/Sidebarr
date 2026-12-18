import { useFocusEffect, useNavigation } from 'expo-router';
import { type RefObject, useCallback, useEffect, useRef } from 'react';

type ScrollToTopHandle = {
  scrollTo?: (options: { y?: number; animated?: boolean }) => void;
  scrollToOffset?: (options: { offset: number; animated?: boolean }) => void;
};

type TabNavigation = {
  isFocused(): boolean;
  addListener(type: 'tabPress', callback: () => void): () => void;
};

function scrollToTop(node: ScrollToTopHandle | null | undefined, animated: boolean) {
  if (!node) return;
  if (typeof node.scrollToOffset === 'function') {
    node.scrollToOffset({ offset: 0, animated });
    return;
  }
  node.scrollTo?.({ y: 0, animated });
}

/**
 * Pressing this screen's tab returns it to the main section and the top.
 * `onRoot` runs first so in-screen drill-down can reset before the scroll.
 * A press on the open tab scrolls smoothly. A press that switches to the tab
 * jumps to the top once that screen is showing.
 */
export function useTabRoot<T extends ScrollToTopHandle>(ref?: RefObject<T | null>, onRoot?: () => void) {
  const navigation = useNavigation() as TabNavigation;
  const onRootRef = useRef(onRoot);
  useEffect(() => {
    onRootRef.current = onRoot;
  });
  const pendingScroll = useRef(false);

  useEffect(() => {
    return navigation.addListener('tabPress', () => {
      onRootRef.current?.();
      if (navigation.isFocused()) {
        scrollToTop(ref?.current, true);
        return;
      }
      pendingScroll.current = true;
      requestAnimationFrame(() => scrollToTop(ref?.current, false));
    });
  }, [navigation, ref]);

  useFocusEffect(
    useCallback(() => {
      if (!pendingScroll.current) return;
      pendingScroll.current = false;
      const node = ref?.current;
      if (!node) return;
      requestAnimationFrame(() => scrollToTop(node, false));
    }, [ref]),
  );
}
