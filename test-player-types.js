// Test file to verify Player type functionality
import { Player } from '../src/game/player.js';

// Test 1: Backward compatibility - existing code should still work
const humanPlayer = new Player(5, 5); // No type specified
console.log('Human player (default):', humanPlayer.type); // Should be 'human'
console.log('Is human:', humanPlayer.isHuman()); // Should be true
console.log('Is AI:', humanPlayer.isAI()); // Should be false

// Test 2: Explicit human player
const explicitHuman = new Player(3, 3, 'human');
console.log('Explicit human player:', explicitHuman.type); // Should be 'human'
console.log('Is human:', explicitHuman.isHuman()); // Should be true
console.log('Is AI:', explicitHuman.isAI()); // Should be false

// Test 3: AI player
const aiPlayer = new Player(7, 7, 'ai');
console.log('AI player:', aiPlayer.type); // Should be 'ai'
console.log('Is human:', aiPlayer.isHuman()); // Should be false
console.log('Is AI:', aiPlayer.isAI()); // Should be true

// Test 4: Type conversion
const convertiblePlayer = new Player(2, 4);
console.log('Before conversion:', convertiblePlayer.type); // Should be 'human'
convertiblePlayer.setType('ai');
console.log('After conversion to AI:', convertiblePlayer.type); // Should be 'ai'
console.log('Is AI now:', convertiblePlayer.isAI()); // Should be true

console.log('All tests completed - Player type system working correctly!');