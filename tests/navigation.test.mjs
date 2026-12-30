import test from 'node:test';
import assert from 'node:assert/strict';
import {navFromHash,navFromScroll} from '../navigation.js';
test('navigation hash selects correct item including back/forward and deep links',()=>{assert.equal(navFromHash('#method'),'method');assert.equal(navFromHash('#analyze'),'analyze');assert.equal(navFromHash(''),'analyze');assert.equal(navFromHash('#invalid'),'analyze')});
test('settled manual scroll tracks actual navigation, including bottom alignment',()=>{assert.equal(navFromScroll({methodTop:850,viewportHeight:800,scrollY:0,documentHeight:2400}),'analyze');assert.equal(navFromScroll({methodTop:180,viewportHeight:800,scrollY:1280,documentHeight:2400}),'method');assert.equal(navFromScroll({methodTop:500,viewportHeight:800,scrollY:1600,documentHeight:2400}),'method');assert.equal(navFromScroll({methodTop:900,viewportHeight:800,scrollY:100,documentHeight:2400}),'analyze')});
