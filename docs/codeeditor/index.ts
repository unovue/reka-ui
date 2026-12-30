import sdk from '@stackblitz/sdk'
import LZString from 'lz-string'
import { version } from '../../package.json'
import { dependencies as docsDependencies, devDependencies as docsDevDependencies } from '../package.json'

const examplePackages: Record<string, string> = {
  ...docsDependencies,
  '@iconify/vue': docsDevDependencies['@iconify/vue'],
  '@radix-ui/colors': docsDevDependencies['@radix-ui/colors'],
}
// Examples import packages in Vue and TypeScript, CSS @imports, and Tailwind's require() calls.
const PACKAGE_IMPORT = /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]((?:@[\w.-]+\/)?[\w.-]+)(?:\/[^'"]*)?['"]/g

// The format CodeSandbox's define API expects: LZ-compressed JSON as URL-safe base64.
const PLUS = /\+/g
const SLASH = /\//g
const TRAILING_PADDING = /=+$/

function getParameters(parameters: { files: Record<string, any>, template: string }) {
  return LZString.compressToBase64(JSON.stringify(parameters))
    .replace(PLUS, '-')
    .replace(SLASH, '_')
    .replace(TRAILING_PADDING, '')
}

export function makeCodeSandboxParams(componentName: string, sources: Record<string, string>) {
  let files: Record<string, any> = {}
  files = constructFiles(componentName, sources)
  files['.codesandbox/Dockerfile'] = {
    content: [
      'FROM node:23',
      'ENV COREPACK_ENABLE_DOWNLOAD_PROMPT = 0',
      'RUN corepack enable',
    ].join('\n'),
    isBinary: false,
  }
  return getParameters({ files, template: 'node' })
}

export function makeStackblitzParams(componentName: string, sources: Record<string, string>) {
  const files: Record<string, string> = {}
  Object.entries(constructFiles(componentName, sources))
    .filter(([_, v]) => Boolean(v))
    .forEach(([k, v]) => {
      if (typeof v !== 'string' && 'content' in v)
        files[`${k}`] = typeof v.content === 'object' ? JSON.stringify(v.content, null, 2) : v.content
    })
  return sdk.openProject({
    title: `${componentName} - Reka UI`,
    files,
    template: 'node',
  }, {
    newWindow: true,
    openFile: ['src/App.vue'],
  })
}

const viteConfig = {
  'vite.config.ts': {
    content: `import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwind from 'tailwindcss'
import autoprefixer from 'autoprefixer'

export default defineConfig({
  css: {
    postcss: {
      plugins: [tailwind(), autoprefixer()],
    }
  },
  plugins: [vue()],
})`,
    isBinary: false,
  },
  'index.html': {
    content: `<!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Vite + Vue + TS</title>
      </head>
      <body>
        <div id="app"></div>
        <script type="module" src="./src/main.ts"></script>
      </body>
    </html>
    `,
    isBinary: false,
  },
}

function constructFiles(componentName: string, sources: Record<string, string>) {
  const dependencies: Record<string, string> = {
    'vue': 'latest',
    'reka-ui': version,
    'temporal-polyfill-lite': 'latest',
  }

  const devDependencies = {
    'vite': 'latest',
    '@vitejs/plugin-vue': 'latest',
    'vue-tsc': 'latest',
    'tailwindcss': '^3.4.13',
    'autoprefixer': 'latest',
    'typescript': 'latest',
  }

  const sourceFiles: Record<string, { isBinary: boolean, content: string }> = {}
  for (const [filename, content] of Object.entries(sources)) {
    for (const [, name] of content.matchAll(PACKAGE_IMPORT)) {
      if (!Object.hasOwn(dependencies, name) && Object.hasOwn(examplePackages, name))
        dependencies[name] = examplePackages[name]
    }
    if (filename.endsWith('.ts') || (filename.endsWith('.vue') && filename !== 'index.vue'))
      sourceFiles[`src/${filename}`] = { isBinary: false, content }
  }

  const files = {
    'package.json': {
      content: {
        name: `reka-ui-${componentName.toLowerCase().replace(/ /g, '-')}`,
        description: `Demo project for ${componentName} from Reka UI`,
        keywords: [],
        private: true,
        version: '0.0.0',
        scripts: {
          start: 'vite',
          dev: 'vite',
          serve: 'vite',
        },
        dependencies,
        devDependencies,
      },
      isBinary: false,
    },
    ...viteConfig,
    'tailwind.config.cjs': sources['tailwind.config.js'] && {
      content: sources['tailwind.config.js'].replace('content: [\'./**/*.vue\']', 'content: [\'./src/**/*.{vue,ts,js}\', \'./index.html\']'),
      isBinary: false,
    },
    'src/main.ts': {
      content: `import { install } from 'temporal-polyfill-lite/calendars-full/shim';
import { createApp } from 'vue';
import App from './App.vue';
import './global.css';

// The date components need Temporal; keep the browser's own when it has one.
install(false);

createApp(App).mount('#app')`,
      isBinary: false,
    },
    'src/App.vue': {
      isBinary: false,
      content: sources['index.vue'],
    },
    'src/styles.css': sources['styles.css'] && {
      isBinary: false,
      content: sources['styles.css'],
    },
    ...sourceFiles,
    'src/global.css': {
      content: `@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  font-family: system-ui;
  width: 100vw;
  height: 100vh;
  background-image: linear-gradient(to bottom right, hsl(173, 80.0%, 36.0%) 0%, hsl(151, 55.0%, 41.5%) 100%);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 120px;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}`,
      isBinary: false,
    },
  }

  return files
}
