import './styles/main.css';
import { createDataSourceAdapter } from './adapters';
import { BrowserImageProcessor } from './core/imageProcessor';
import { mountApp } from './ui/app';

const adapter = createDataSourceAdapter();
const imageProcessor = new BrowserImageProcessor();

mountApp(adapter, imageProcessor);
