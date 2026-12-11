export const THEME_KEY = 'meridiani.theme';

// Način nastavimo pred prvim izrisom, da stran ne utripne svetlo
export const themeScript = `try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}`;
