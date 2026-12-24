import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { prepararAplicativo } from './app/shared/aplicativo';

prepararAplicativo();

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
