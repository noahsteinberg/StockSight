import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecommendations } from '../src/recommendation-api.js';
import { recommendationFixture } from './recommendation-fixture.js';

test('recommendation identity, ranking method and displayed ties are checked', () => {
  for(const method of ['momentum','variability']){
    const options={method,mine:false,symbols:['AAPL','MSFT']};
    const body=recommendationFixture({method});
    assert.equal(parseRecommendations(body,options).leader_symbols[0],method==='momentum'?'MSFT':'AAPL');
    assert.equal(parseRecommendations(recommendationFixture({method,tie:true}),options).leading_count,2);
  }
});

test('rejects fabricated leaders, inconsistent numbers and mismatched owners/symbols', () => {
  const edits=[b=>{b.leader_symbols=['AAPL'];},b=>{b.leading_count=0;},b=>{b.profile_applied=true;},
    b=>{b.requested_symbols=['MSFT','AAPL'];},b=>{b.items[0].as_of='2026-02-30';},
    b=>{b.items[0].metric_pct=99;},b=>{b.items[0].series_revision='other';},
    b=>{b.items.reverse();},b=>{b.items[0].source_url='javascript:alert(1)';},b=>{b.items[0].latest_close=0;}];
  for(const edit of edits){const body=recommendationFixture();edit(body);
    assert.throws(()=>parseRecommendations(body,{method:'momentum',mine:false,symbols:['AAPL','MSFT']}),/incomplete or inconsistent/);}
});

test('Compare rejects a joint leader outside the selected stocks', () => {
  const symbols = ['AAPL', 'MSFT'];
  const body = recommendationFixture();
  body.leader_symbols.push('NVDA');
  body.leading_count += 1;
  assert.throws(
    () => parseRecommendations(body, { method: 'momentum', mine: false, symbols }),
    /incomplete or inconsistent/
  );
});

test('unavailable data cannot smuggle a winner; profile flags need actual sector matches', () => {
  const body=recommendationFixture({mine:true});
  assert.equal(parseRecommendations(body,{method:'momentum',mine:true,symbols:['AAPL','MSFT']}).items[0].profile_match,true);
  const unavailable={...recommendationFixture(),status:'unavailable',reason:'incomplete_comparison',leader_symbols:[],leading_count:0};
  assert.equal(parseRecommendations(unavailable,{method:'momentum',mine:false,symbols:['AAPL','MSFT']}).status,'unavailable');
  assert.throws(()=>parseRecommendations({...unavailable,leader_symbols:['MSFT'],leading_count:1},{method:'momentum',mine:false,symbols:['AAPL','MSFT']}));
});
