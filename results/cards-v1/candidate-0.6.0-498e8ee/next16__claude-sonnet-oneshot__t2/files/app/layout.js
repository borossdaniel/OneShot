import React from 'react';

export const metadata = {
  title: 'oneshot-next16',
};

export default function RootLayout({ children }) {
  return React.createElement(
    'html',
    { lang: 'en' },
    React.createElement('body', null, children)
  );
}
