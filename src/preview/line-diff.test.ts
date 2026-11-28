import {
  describe,
  expect,
  it
} from 'vitest';

import { diffLines } from './line-diff.ts';

describe('diffLines', () => {
  it('should find nothing between equal contents', () => {
    expect(diffLines('a\nb', 'a\nb')).toEqual([]);
  });

  it('should report a line rewritten in place with its 1-based line number', () => {
    expect(diffLines('title\n[[note]]\nend', 'title\n[note](<note.md>)\nend')).toEqual([
      { after: '[note](<note.md>)', before: '[[note]]', lineNumber: 2 }
    ]);
  });

  it('should report separate stretches separately, in note order', () => {
    const before = '[[a]]\nsame 1\nsame 2\nsame 3\n[[b]]';
    const after = '[a](a.md)\nsame 1\nsame 2\nsame 3\n[b](b.md)';

    expect(diffLines(before, after)).toEqual([
      { after: '[a](a.md)', before: '[[a]]', lineNumber: 1 },
      { after: '[b](b.md)', before: '[[b]]', lineNumber: 5 }
    ]);
  });

  it('should keep an added sub-bullet with the line it follows', () => {
    expect(diffLines('- ![[image.png]]\nnext', '- [[image.png]]\n  - image.png\nnext')).toEqual([
      { after: '- [[image.png]]\n  - image.png', before: '- ![[image.png]]', lineNumber: 1 }
    ]);
  });

  it('should report a pure addition and a pure removal', () => {
    expect(diffLines('a\nc', 'a\nb\nc')).toEqual([{ after: 'b', before: '', lineNumber: 2 }]);
    expect(diffLines('a\nb\nc', 'a\nc')).toEqual([{ after: '', before: 'b', lineNumber: 2 }]);
  });

  it('should diff a middle where unchanged lines sit between changed ones', () => {
    const before = 'x\n1\ny\n2\nz';
    const after = 'x\none\ny\ntwo\nz\nend';

    expect(diffLines(before, after)).toEqual([
      { after: 'one', before: '1', lineNumber: 2 },
      { after: 'two', before: '2', lineNumber: 4 },
      { after: 'end', before: '', lineNumber: 6 }
    ]);
  });

  it('should handle a change from or to an empty content', () => {
    expect(diffLines('', 'a')).toEqual([{ after: 'a', before: '', lineNumber: 1 }]);
    expect(diffLines('a', '')).toEqual([{ after: '', before: 'a', lineNumber: 1 }]);
  });
});
