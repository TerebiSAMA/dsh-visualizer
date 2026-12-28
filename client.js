/** Client half of the visualizer bundle: renders ```viz fences in chat. */
window.__ModuleLoader__.load({
  id: '@local/dsh-visualizer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const MAX_CODE_CHARS = 200000;
    const MIN_HEIGHT = 60;
    const MAX_HEIGHT = 2200;
    const FIRST_HEIGHT_TIMEOUT_MS = 4000;
    const CDN_HOSTS = [
      'https://cdnjs.cloudflare.com',
      'https://cdn.jsdelivr.net',
      'https://unpkg.com',
      'https://esm.sh',
    ];
    const CDN_LIST = CDN_HOSTS.join(' ');
    const CSP = [
      "default-src 'none'",
      `style-src 'unsafe-inline' ${CDN_LIST}`,
      `script-src 'unsafe-inline' ${CDN_LIST}`,
      `img-src data: blob: ${CDN_LIST}`,
      `font-src data: ${CDN_LIST}`,
      `connect-src ${CDN_LIST}`,
      "base-uri 'none'",
      "form-action 'none'",
      "object-src 'none'",
    ].join('; ');

    // Each target lists DSH tokens from most to least preferred; the first one
    // the running theme actually defines wins. Token names follow
    // dsh-client-ui-theme/src/styles/design-platform.css.
    const TOKEN_MAP = [
      ['--color-background-primary', ['--dsw-alias-bg-base']],
      ['--color-text-primary', ['--dsw-alias-label-primary']],
      ['--color-text-secondary', ['--dsw-alias-label-secondary']],
      ['--color-text-tertiary', ['--dsw-alias-label-tertiary']],
      ['--color-text-info', ['--dsw-alias-link', '--dsw-alias-state-business-primary', '--dsw-alias-brand-primary']],
      ['--color-text-danger', ['--dsw-alias-state-error-primary', '--dsw-alias-state-error-secondary']],
      ['--color-text-success', ['--dsw-alias-state-success-primary']],
      ['--color-text-warning', ['--dsw-alias-state-warn-primary']],
      ['--color-border-tertiary', ['--dsw-alias-border-l2', '--dsw-alias-border-l1']],
      ['--color-border-secondary', ['--dsw-alias-border-l3', '--dsw-alias-border-l2']],
      ['--color-border-primary', ['--dsw-alias-border-l4', '--dsw-alias-border-l3']],
    ];

    let themeService = null;
    let warnedMissing = false;
    const themeListeners = new Set();

    function subscribeTheme(listener) {
      themeListeners.add(listener);
      return () => themeListeners.delete(listener);
    }

    function readVar(name) {
      try {
        const value = getComputedStyle(document.body).getPropertyValue(name);
        return value ? value.trim() : '';
      } catch (error) {
        return '';
      }
    }

    function normalizeLength(value, fallback) {
      return /^\d+(?:\.\d+)?px$/.test(value || '') ? value : fallback;
    }

    function parseColor(value) {
      const match = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)/i.exec(value || '');
      if (match === null) return null;
      const r = Number(match[1]);
      const g = Number(match[2]);
      const b = Number(match[3]);
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    }

    function mix(color, percent) {
      return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
    }

    function readTheme() {
      const vars = {};
      const missing = [];
      for (const [target, candidates] of TOKEN_MAP) {
        let resolved = '';
        for (const token of candidates) {
          const value = readVar(token);
          if (value !== '') {
            resolved = value;
            break;
          }
        }
        if (resolved === '') missing.push(target);
        else vars[target] = resolved;
      }
      const secondary = vars['--color-text-secondary'] || vars['--color-text-primary'] || '';
      if (!vars['--color-text-tertiary'] && secondary !== '') {
        vars['--color-text-tertiary'] = mix(secondary, 70);
      }
      if (missing.length > 0 && !warnedMissing && typeof console !== 'undefined' && console.warn) {
        warnedMissing = true;
        console.warn('[dsh-visualizer] theme tokens missing:', missing.join(', '));
      }

      const bodyStyle = getComputedStyle(document.body);
      const sans = readVar('--dsw-font-family') || bodyStyle.fontFamily || '';
      if (sans !== '' && !/^(?:serif|"Times New Roman"|Times)/i.test(sans)) vars['--font-sans'] = sans;
      const mono = readVar('--ds-font-family-code') || readVar('--dsh-font-family-code');
      if (mono !== '') vars['--font-mono'] = mono;
      vars['--font-size-base'] = normalizeLength(readVar('--dsh-content-font-size'), '14px');
      vars['--font-size-code'] = normalizeLength(readVar('--dsh-code-font-size'), '11px');

      let dark = null;
      if (themeService !== null) {
        try {
          const snapshot = themeService.getTheme();
          const scheme = snapshot && snapshot.active && snapshot.active.colorScheme;
          if (scheme === 'dark' || scheme === 'light') dark = scheme === 'dark';
        } catch (error) {
          dark = null;
        }
      }
      if (dark === null) {
        if (document.body.hasAttribute('data-ds-dark-theme')) dark = true;
        else {
          const luminance = parseColor(vars['--color-background-primary'] || '');
          dark = luminance === null ? false : luminance < 0.5;
        }
      }
      return { vars, dark };
    }

    const RESIZE_SCRIPT = [
      '(function () {',
      '  var last = -1; var timer = null;',
      '  function send() {',
      '    var d = document.documentElement; var b = document.body;',
      '    var height = Math.ceil(Math.max(d.scrollHeight, b ? b.scrollHeight : 0, b ? b.offsetHeight : 0));',
      '    if (height === last) return; last = height;',
      "    parent.postMessage({ type: 'dsh-viz-height', height: height }, '*');",
      '  }',
      '  function later() { if (timer !== null) return; timer = setTimeout(function () { timer = null; send(); }, 80); }',
      "  window.addEventListener('load', send);",
      "  window.addEventListener('resize', later);",
      '  function observe() {',
      '    if (window.ResizeObserver) { var ro = new ResizeObserver(later); ro.observe(document.documentElement); if (document.body) ro.observe(document.body); }',
      '    if (window.MutationObserver && document.body) { var mo = new MutationObserver(later); mo.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true }); }',
      '    send();',
      '  }',
      "  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe); else observe();",
      "  window.addEventListener('message', function (event) {",
      '    var data = event.data;',
      "    if (!data || data.type !== 'dsh-viz-theme') return;",
      '    var root = document.documentElement;',
      '    for (var key in data.vars) { if (Object.prototype.hasOwnProperty.call(data.vars, key)) root.style.setProperty(key, data.vars[key]); }',
      "    root.setAttribute('data-viz-theme', data.dark ? 'dark' : 'light');",
      '    last = -1; later();',
      '  });',
      '})();',
    ].join('\n');

    const BASE_STYLE = [
      ':root{',
      '--font-sans:system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      '--font-serif:ui-serif,Georgia,"Times New Roman",serif;',
      '--font-mono:ui-monospace,"SF Mono","JetBrains Mono",Consolas,"Liberation Mono",monospace;',
      '--font-size-base:14px;--font-size-code:11px;',
      '--border-radius-md:8px;--border-radius-lg:12px;--border-radius-xl:16px;',
      '--color-background-secondary:color-mix(in srgb,var(--color-background-primary) 96%,var(--color-text-primary) 4%);',
      '--color-background-tertiary:color-mix(in srgb,var(--color-background-primary) 92%,var(--color-text-primary) 8%);',
      '--color-background-info:color-mix(in srgb,var(--color-text-info) 12%,transparent);',
      '--color-background-danger:color-mix(in srgb,var(--color-text-danger) 12%,transparent);',
      '--color-background-success:color-mix(in srgb,var(--color-text-success) 12%,transparent);',
      '--color-background-warning:color-mix(in srgb,var(--color-text-warning) 12%,transparent);',
      '--color-border-tertiary:color-mix(in srgb,var(--color-text-primary) 10%,transparent);',
      '--color-border-secondary:color-mix(in srgb,var(--color-text-primary) 12%,transparent);',
      '--color-border-primary:color-mix(in srgb,var(--color-text-primary) 16%,transparent);',
      '}',
      'html[data-viz-theme="light"]{color-scheme:light;--color-background-primary:#ffffff;--color-text-primary:#0f1115;--color-text-secondary:#61666b;--color-text-tertiary:#81858c;--color-text-info:#4176e6;--color-text-danger:#ec1313;--color-text-success:#22c55e;--color-text-warning:#f59e0b;}',
      'html[data-viz-theme="dark"]{color-scheme:dark;--color-background-primary:#151517;--color-text-primary:#f5f7fa;--color-text-secondary:#cfd3d6;--color-text-tertiary:#adb2b8;--color-text-info:#7aaaff;--color-text-danger:#f25a5a;--color-text-success:#22c55e;--color-text-warning:#f59e0b;}',
      'html,body{margin:0;padding:0;background:transparent;}',
      'body{font-family:var(--font-sans);font-size:var(--font-size-base);line-height:1.6;color:var(--color-text-primary);-webkit-font-smoothing:antialiased;word-wrap:break-word;overflow-wrap:anywhere;}',
      '*,*::before,*::after{box-sizing:border-box;}',
      'a{color:var(--color-text-info);text-decoration:none;}',
      'code,pre,kbd,samp{font-family:var(--font-mono);font-size:var(--font-size-code);}',
      'svg{max-width:100%;}',
      '::-webkit-scrollbar{width:8px;height:8px;}::-webkit-scrollbar-thumb{background:var(--color-border-secondary);border-radius:4px;}',
    ].join('');

    function escapeForeignDocumentTags(code) {
      // A stray closing tag would end the iframe document early and truncate
      // the resize script; the format only accepts body fragments anyway.
      return code.replace(/<\/?(?:html|head|body)(?=[\s>])/gi, (tag) => tag.replace('<', '&lt;'));
    }

    function variablesBlock(theme) {
      const parts = [];
      for (const key in theme.vars) {
        if (!Object.prototype.hasOwnProperty.call(theme.vars, key)) continue;
        parts.push(`${key}:${theme.vars[key]};`);
      }
      return parts.join('');
    }

    function buildSrcDoc(code, theme) {
      const themeAttribute = theme.dark ? 'dark' : 'light';
      const lang = document.documentElement.lang || 'zh-CN';
      const varBlock = variablesBlock(theme);
      return '<!DOCTYPE html><html lang="' + lang + '" data-viz-theme="' + themeAttribute + '"><head>'
        + '<meta charset="utf-8">'
        + '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">'
        + '<meta name="viewport" content="width=device-width, initial-scale=1">'
        + '<style>:root{' + varBlock + '}' + BASE_STYLE + '</style>'
        + '</head><body><div id="dsh-viz-root">' + escapeForeignDocumentTags(code) + '</div>'
        + '<scr' + 'ipt>' + RESIZE_SCRIPT + '</scr' + 'ipt>'
        + '</body></html>';
    }

    function VizBlock(props) {
      const code = typeof props.code === 'string' ? props.code : '';
      const streaming = props.streaming === true;
      const children = props.children === undefined ? null : props.children;
      const frameRef = React.useRef(null);
      const [theme, setTheme] = React.useState(readTheme);
      const [height, setHeight] = React.useState(0);
      const [status, setStatus] = React.useState('pending');
      const zh = String(document.documentElement.lang || '').toLowerCase().indexOf('zh') === 0;
      const oversized = code.length > MAX_CODE_CHARS;

      const rendered = React.useMemo(() => {
        if (!code || streaming || code.length > MAX_CODE_CHARS) return null;
        try {
          return buildSrcDoc(code, theme);
        } catch (error) {
          return null;
        }
        // The iframe box is built once per fence; theme updates travel by message.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [code, streaming]);

      React.useEffect(() => {
        const update = () => setTheme(readTheme());
        const unsubscribe = subscribeTheme(update);
        const observer = new MutationObserver(update);
        observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class', 'style'] });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class', 'style'] });
        const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        if (media && media.addEventListener) media.addEventListener('change', update);
        return () => {
          unsubscribe();
          observer.disconnect();
          if (media && media.removeEventListener) media.removeEventListener('change', update);
        };
      }, []);

      React.useEffect(() => {
        const onMessage = (event) => {
          const data = event.data;
          if (!data || data.type !== 'dsh-viz-height') return;
          const frame = frameRef.current;
          if (frame === null || event.source !== frame.contentWindow) return;
          const next = Number(data.height);
          if (!Number.isFinite(next)) return;
          setHeight(Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.ceil(next))));
          setStatus('ready');
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
      }, []);

      React.useEffect(() => {
        if (rendered === null) return undefined;
        setStatus('pending');
        setHeight(0);
        const timer = setTimeout(() => {
          setStatus((current) => (current === 'pending' ? 'timeout' : current));
        }, FIRST_HEIGHT_TIMEOUT_MS);
        return () => clearTimeout(timer);
      }, [rendered]);

      const postTheme = React.useCallback(() => {
        const frame = frameRef.current;
        if (frame === null) return;
        const win = frame.contentWindow;
        if (win === null) return;
        win.postMessage({ type: 'dsh-viz-theme', vars: theme.vars, dark: theme.dark }, '*');
      }, [theme]);

      React.useEffect(() => {
        postTheme();
      }, [postTheme]);

      if (rendered === null) {
        if (!streaming && oversized) {
          return h('div', {
            style: { fontSize: 'var(--dsh-content-font-size-secondary, 13px)', lineHeight: 1.5, color: 'var(--dsw-alias-label-tertiary)', margin: '6px 0' },
            'data-dsh-visualizer': '',
          }, h('div', { style: { marginBottom: '6px' } }, zh
            ? `可视化内容超过 ${MAX_CODE_CHARS} 字符上限，已按代码块显示。`
            : `Visualization exceeds the ${MAX_CODE_CHARS}-character limit; showing the source instead.`), children);
        }
        return children;
      }

      const notice = status === 'timeout'
        ? h('div', {
          style: { fontSize: 'var(--dsh-content-font-size-secondary, 13px)', lineHeight: 1.5, color: 'var(--dsw-alias-label-tertiary)', margin: '6px 0' },
        }, zh
          ? '可视化未能渲染（脚本被阻止或内容无效），已显示源代码。'
          : 'Visualization failed to render (script blocked or invalid content); showing the source instead.')
        : null;

      return h('div', {
        style: { width: '100%', maxWidth: '100%' },
        'data-dsh-visualizer': '',
      },
      notice,
      status === 'timeout' ? children : null,
      status === 'timeout' ? null : h('iframe', {
        ref: frameRef,
        title: zh ? '可视化' : 'Visualization',
        srcDoc: rendered,
        sandbox: 'allow-scripts',
        referrerPolicy: 'no-referrer',
        onLoad: postTheme,
        style: {
          width: '100%',
          height: `${height > 0 ? height : MIN_HEIGHT}px`,
          border: '0',
          display: status === 'ready' ? 'block' : 'none',
          background: 'transparent',
          colorScheme: 'normal',
        },
      }));
    }

    if (window.__DSH_VISUALIZER_TEST__ === true) {
      window.__dshVisualizerInternals = { buildSrcDoc, readTheme };
    }

    return {
      inject: ['slots', 'theme'],
      apply(ctx) {
        themeService = ctx.theme || null;
        if (themeService !== null) {
          ctx.effect(() => {
            const off = ctx.on('theme/change', () => {
              for (const listener of themeListeners) listener();
            });
            return () => {
              if (typeof off === 'function') off();
            };
          }, 'dsh-visualizer: theme sync');
        }
        ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
          name: 'conversation.chat.markdown.fence',
          key: 'viz',
          id: '@local/dsh-visualizer/fence',
        }, VizBlock));
      },
    };
  },
});