import test from 'node:test';
import assert from 'node:assert/strict';
import {detectPaper,estimateSkew,tileRanges} from '../src/preprocess.js';
test('receipt segmentation finds bright document on dark background',()=>{
 const width=100,height=200,data=new Uint8ClampedArray(width*height*4);
 for(let y=10;y<190;y++)for(let x=20;x<80;x++)data.fill(255,(y*width+x)*4,(y*width+x)*4+4);
 const quad=detectPaper(data,width,height);assert.equal(quad[0].x,20);assert.equal(quad[0].y,10);assert.equal(quad[2].y,189);
});
test('blank input has no skew estimate',()=>assert.equal(estimateSkew(new Uint8ClampedArray(40*40*4).fill(255),40,40),0));
test('long receipt tiles overlap and cover all rows',()=>{
 const ranges=tileRanges(100,600,2);assert.equal(ranges[0].y,0);assert.equal(ranges.at(-1).y+ranges.at(-1).height,600);assert.ok(ranges[1].y<200);
 assert.throws(()=>tileRanges(100,600,0),RangeError);
});
