import 'bootstrap/dist/css/bootstrap.min.css';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('App container not found');

mount(App, { target });