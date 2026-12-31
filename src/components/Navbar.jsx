import React, { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { navItems } from '../data/jobs'
import './navigation.css'

function Navbar() {
  const [expanded, setExpanded] = useState(false)
  return (
    <nav className="main-nav" aria-label="Main navigation">
      <div className="container nav-row accessible-nav">
        <button type="button" className="nav-menu-toggle" aria-expanded={expanded} aria-controls="main-nav-items" onClick={() => setExpanded(value => !value)}>Menu {expanded ? '−' : '+'}</button>
        <div id="main-nav-items" className={`nav-menu-items${expanded ? ' is-open' : ''}`}>
          {navItems.filter(item => item.to !== '/blog').map(item => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={() => setExpanded(false)} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>{item.label}</NavLink>
          ))}
          <a className="nav-link" href="/career-guides/">Career Guides</a>
          <NavLink className="nav-link" to="/about" onClick={() => setExpanded(false)}>About</NavLink>
        </div>
      </div>
    </nav>
  )
}
export default Navbar
