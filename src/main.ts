import './ui/styles.css';
import { loadGameTables } from './sim/data';
import { loadGame } from './core/save';
import { createNewState } from './sim/game';
import { createCityScene } from './scene/city';
import { App } from './ui/app';

async function boot(): Promise<void> {
  const ui = document.getElementById('ui');
  const canvas = document.getElementById('city');
  if (!ui || !(canvas instanceof HTMLCanvasElement)) {
    throw new Error('页面结构缺失：找不到 #ui 或 #city。');
  }

  const tables = await loadGameTables();
  const loaded = await loadGame();
  const state = loaded.state ?? createNewState();

  let app: App | null = null;
  const scene = createCityScene(canvas, (name, flavor) => {
    app?.notifyBuilding(name, flavor);
  });
  app = new App(ui, tables, scene, state, loaded.warning);
  app.start();
}

function renderFatal(error: unknown): void {
  const ui = document.getElementById('ui');
  if (!ui) return;
  const message = error instanceof Error ? `${error.message}` : String(error);
  ui.innerHTML = `
    <div class="screen fatal-screen">
      <div class="fatal-card">
        <h2>游戏启动失败</h2>
        <p>${message.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
        <p class="muted small">如果是数据表报错，请检查 public/data/*.json；改完刷新页面即可，无需重新构建。</p>
      </div>
    </div>`;
}

boot().catch(renderFatal);
