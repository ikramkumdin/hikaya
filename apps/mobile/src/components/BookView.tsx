import { useEffect, useState, type ComponentType } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import type { BookTemplate, Journal } from '@tj/core';
import { previewHtml } from '@/lib/book';
import { C } from './ui';

// react-native-webview's default generic (P = undefined) collapses to `never` under TypeScript 6
const WebView = RNWebView as unknown as ComponentType<WebViewProps>;

/** Live book preview. Re-renders (debounced) when the journal or template changes. */
export function BookView({ journal, template, scrollToPage, mode = 'pages' }: { journal: Journal; template: BookTemplate; scrollToPage?: number; mode?: 'pages' | 'book' }) {
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      previewHtml(journal, template, mode, mode === 'book' ? scrollToPage : 1).then((h) => live && setHtml(h));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journal, template, mode]);

  const jump = scrollToPage && mode === 'pages'
    ? `(function(){var p=document.querySelectorAll('.page')[${scrollToPage - 1}];if(p)p.scrollIntoView();})();true;`
    : 'true;';

  return (
    <View style={st.wrap}>
      {html ? (
        <WebView
          originWhitelist={['*']}
          source={{ html }}
          style={st.web}
          injectedJavaScript={jump}
          scrollEnabled={mode === 'pages'}
          bounces={mode === 'pages'}
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith('data:') || r.navigationType !== 'click'}
        />
      ) : (
        <ActivityIndicator style={{ marginTop: 40 }} color={C.forest} />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.desk },
  web: { flex: 1, backgroundColor: C.desk },
});
