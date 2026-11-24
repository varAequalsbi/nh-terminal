import React from 'react';
import { Link } from 'react-router-dom';
import './layout.css';

const links = [
  ['Help Center', '/help-center'],
  ['FAQ', '/faq'],
  ['Terms', '/terms'],
  ['Privacy', '/privacy'],
  ['Risk Disclosure', '/risk-disclosure'],
];

export default function Footer() {
  return (
    <footer className="site-footer">
      <span className="footer-copyright">© {new Date().getFullYear()} NH Terminal</span>
      <nav aria-label="Help and legal">
        {links.map(([label, to]) => (
          <Link to={to} key={to}>
            {label}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
