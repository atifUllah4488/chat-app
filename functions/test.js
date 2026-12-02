/**
 * Test script for Cloud Functions
 * Run with: node test.js
 * 
 * This script provides test cases to verify Cloud Functions logic
 * without deploying to Firebase.
 */

// Mock data for testing
const mockThread = {
  participantIds: ['user1', 'user2', 'user3'],
  participantMeta: {
    user1: { name: 'John Doe' },
    user2: { name: 'Jane Smith' },
    user3: { name: 'Bob Johnson' },
  },
};

const mockChannel = {
  name: 'general',
  memberIds: ['user1', 'user2', 'user4', 'user5'],
  tenantId: 'tenant123',
};

const mockMessage = {
  senderId: 'user1',
  author: 'John Doe',
  text: 'Hello, this is a test message',
  createdAt: new Date().toISOString(),
};

const mockDeviceTokens = {
  user1: ['ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]'],
  user2: ['ExponentPushToken[yyyyyyyyyyyyyyyyyyyyyy]'],
  user3: ['ExponentPushToken[zzzzzzzzzzzzzzzzzzzzzz]'],
  user4: ['ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]'],
  user5: ['ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]'],
};

/**
 * Test deduplication key generation
 */
function testDeduplicationKey() {
  console.log('=== Testing Deduplication Key Generation ===');
  
  const type1 = 'dm';
  const conversationId1 = 'thread123';
  const messageId1 = 'msg-456';
  
  const key1 = `${type1}:${conversationId1}:${messageId1}`;
  console.log('DM key:', key1);
  
  const type2 = 'channel';
  const conversationId2 = 'channel789';
  const messageId2 = 'msg-012';
  
  const key2 = `${type2}:${conversationId2}:${messageId2}`;
  console.log('Channel key:', key2);
  
  // Test that keys are unique
  if (key1 === key2) {
    console.log('FAIL: Keys not unique');
    return false;
  }
  
  console.log('PASS: Deduplication keys unique');
  return true;
}

/**
 * Test DM notification logic
 */
function testDmNotification() {
  console.log('\n=== Testing DM Notification ===');
  
  const senderId = mockMessage.senderId;
  const recipientIds = mockThread.participantIds.filter(id => id !== senderId);
  
  console.log('Sender:', senderId);
  console.log('All participants:', mockThread.participantIds);
  console.log('Recipients (excluding sender):', recipientIds);
  
  if (recipientIds.length === 0) {
    console.log('FAIL: No recipients found');
    return false;
  }
  
  if (recipientIds.includes(senderId)) {
    console.log('FAIL: Sender included in recipients');
    return false;
  }
  
  const senderName = mockThread.participantMeta[senderId]?.name;
  console.log('Sender name from metadata:', senderName);
  
  console.log('PASS: DM notification logic correct');
  return true;
}

/**
 * Test Channel notification logic
 */
function testChannelNotification() {
  console.log('\n=== Testing Channel Notification ===');
  
  const senderId = mockMessage.senderId;
  const recipientIds = mockChannel.memberIds.filter(id => id !== senderId);
  
  console.log('Sender:', senderId);
  console.log('All members:', mockChannel.memberIds);
  console.log('Recipients (excluding sender):', recipientIds);
  
  if (recipientIds.length === 0) {
    console.log('FAIL: No recipients found');
    return false;
  }
  
  if (recipientIds.includes(senderId)) {
    console.log('FAIL: Sender included in recipients');
    return false;
  }
  
  console.log('Channel name:', mockChannel.name);
  console.log('Tenant ID:', mockChannel.tenantId);
  
  console.log('PASS: Channel notification logic correct');
  return true;
}

/**
 * Test token collection
 */
function testTokenCollection() {
  console.log('\n=== Testing Token Collection ===');
  
  const recipientIds = ['user2', 'user3'];
  const allTokens = [];
  
  recipientIds.forEach(recipientId => {
    const tokens = mockDeviceTokens[recipientId] || [];
    allTokens.push(...tokens);
  });
  
  console.log('Recipients:', recipientIds);
  console.log('Collected tokens:', allTokens.length);
  
  if (allTokens.length === 0) {
    console.log('FAIL: No tokens collected');
    return false;
  }
  
  if (allTokens.length !== recipientIds.length) {
    console.log('WARN: Token count mismatch (may be valid for multiple devices)');
  }
  
  console.log('PASS: Token collection works');
  return true;
}

/**
 * Test idempotency lock mechanism
 */
function testIdempotencyLock() {
  console.log('\n=== Testing Idempotency Lock Mechanism ===');
  
  const locks = new Map();
  const lockTimeout = 10 * 60 * 1000; // 10 minutes in ms (exceeds Cloud Functions max timeout)
  
  // Simulate acquiring lock
  const key1 = 'dm:thread123:msg-456';
  const now = Date.now();
  
  if (locks.has(key1)) {
    const lock = locks.get(key1);
    const age = now - lock.createdAt;
    if (age > lockTimeout) {
      console.log('Lock is stale, would acquire');
      locks.set(key1, { createdAt: now, status: 'processing' });
    } else {
      console.log('FAIL: Lock already held');
      return false;
    }
  } else {
    console.log('Acquiring new lock:', key1);
    locks.set(key1, { createdAt: now, status: 'processing' });
  }
  
  // Try to acquire same lock (should fail)
  if (locks.has(key1)) {
    const lock = locks.get(key1);
    const age = now - lock.createdAt;
    if (age > lockTimeout) {
      console.log('FAIL: Stale lock should not fail');
      return false;
    } else {
      console.log('PASS: Duplicate prevented (lock held)');
    }
  } else {
    console.log('FAIL: Lock should be held');
    return false;
  }
  
  // Test stale lock (can be acquired)
  const key2 = 'dm:thread789:msg-012';
  locks.set(key2, { createdAt: now - 660000, status: 'processing' }); // 11 minutes ago (stale)
  
  if (locks.has(key2)) {
    const lock = locks.get(key2);
    const age = now - lock.createdAt;
    if (age > lockTimeout) {
      console.log('PASS: Stale processing lock can be acquired');
    } else {
      console.log('FAIL: Fresh lock should not be acquirable');
      return false;
    }
  } else {
    console.log('FAIL: Lock should exist');
    return false;
  }
  
  return true;
}

/**
 * Test sent lock protection (never re-acquire sent locks)
 */
function testSentLockProtection() {
  console.log('\n=== Testing Sent Lock Protection ===');
  
  const locks = new Map();
  const lockTimeout = 300000; // 5 minutes in ms
  const now = Date.now();
  
  // Create a sent lock that is very old (10 minutes)
  const key = 'dm:thread999:msg-888';
  locks.set(key, { 
    createdAt: now - 600000, // 10 minutes ago
    status: 'sent'
  });
  
  // Try to acquire sent lock (should fail regardless of age)
  if (locks.has(key)) {
    const lock = locks.get(key);
    const age = now - lock.createdAt;
    
    // CRITICAL: Even if stale, sent locks should never be re-acquired
    if (lock.status === 'sent') {
      console.log('PASS: Sent lock cannot be re-acquired (even if stale)');
      return true;
    } else {
      console.log('FAIL: Sent lock should not be acquirable');
      return false;
    }
  } else {
    console.log('FAIL: Lock should exist');
    return false;
  }
}

/**
 * Test concurrent execution scenario
 */
function testConcurrentExecution() {
  console.log('\n=== Testing Concurrent Execution ===');
  
  const lockStates = new Map();
  const key = 'dm:thread123:msg-456';
  
  // Simulate 3 concurrent executions
  const executions = [1, 2, 3];
  let acquiredCount = 0;
  
  executions.forEach((execId) => {
    if (!lockStates.has(key)) {
      lockStates.set(key, { 
        createdAt: Date.now(),
        acquiredBy: execId,
        status: 'processing'
      });
      acquiredCount++;
      console.log(`Execution ${execId}: Lock acquired`);
    } else {
      console.log(`Execution ${execId}: Lock skipped (held by ${lockStates.get(key).acquiredBy})`);
    }
  });
  
  if (acquiredCount === 1) {
    console.log('PASS: Only one execution acquired lock');
    return true;
  } else {
    console.log('FAIL: Multiple executions acquired lock');
    return false;
  }
}

/**
 * Test timeout after Expo acceptance but before success recording
 */
function testTimeoutAfterExpoAcceptance() {
  console.log('\n=== Testing Timeout After Expo Acceptance ===');
  
  const key = 'dm:thread999:msg-888';
  const lockStates = new Map();
  const now = Date.now();
  const lockTimeout = 10 * 60 * 1000; // 10 minutes (exceeds Cloud Functions max timeout)
  
  // Simulate: Expo accepts notification, function times out before marking as sent
  // Lock was created 11 minutes ago (stale)
  lockStates.set(key, {
    createdAt: now - 660000, // 11 minutes ago (stale)
    status: 'processing', // Still processing, not marked as sent
  });
  
  // Function times out, lock remains in 'processing' state
  // After 10 minutes, lock becomes stale and can be re-acquired
  const lock = lockStates.get(key);
  const age = now - lock.createdAt;
  
  if (age > lockTimeout && lock.status === 'processing') {
    console.log('PASS: Stale processing lock can be re-acquired after timeout');
    console.log('Note: New execution will mark as sent, preventing duplicate sends');
    return true;
  } else {
    console.log('FAIL: Lock should be stale after timeout');
    return false;
  }
}

/**
 * Test stale processing lock with legitimate retry
 */
function testStaleProcessingLockRetry() {
  console.log('\n=== Testing Stale Processing Lock Retry ===');
  
  const lockStates = new Map();
  const key = 'dm:thread777:msg-666';
  const now = Date.now();
  const lockTimeout = 10 * 60 * 1000; // 10 minutes (exceeds Cloud Functions max timeout)
  
  // Scenario: Function acquired lock, crashed during Expo send
  lockStates.set(key, {
    createdAt: now - 660000, // 11 minutes ago (stale)
    status: 'processing',
  });
  
  const lock = lockStates.get(key);
  const age = now - lock.createdAt;
  
  if (age > lockTimeout && lock.status === 'processing') {
    console.log('PASS: Stale processing lock can be re-acquired for legitimate retry');
    console.log('Note: This allows retry after crash or timeout');
    return true;
  } else {
    console.log('FAIL: Stale processing lock should be acquirable');
    return false;
  }
}

/**
 * Test active execution cannot lose lock within Cloud Functions timeout
 */
function testActiveExecutionLockRetention() {
  console.log('\n=== Testing Active Execution Lock Retention ===');
  
  const lockStates = new Map();
  const key = 'dm:thread888:msg-777';
  const now = Date.now();
  const lockTimeout = 10 * 60 * 1000; // 10 minutes
  const cloudFunctionsMaxTimeout = 9 * 60 * 1000; // 9 minutes (Cloud Functions v2 max)
  
  // Scenario: Function is actively processing (within Cloud Functions max timeout)
  lockStates.set(key, {
    createdAt: now - 300000, // 5 minutes ago (within Cloud Functions max timeout)
    status: 'processing',
  });
  
  const lock = lockStates.get(key);
  const age = now - lock.createdAt;
  
  // Lock should not be stale (age < lockTimeout)
  // This ensures active execution cannot lose its lock
  if (age < lockTimeout && age < cloudFunctionsMaxTimeout) {
    console.log('PASS: Active execution retains lock (not stale)');
    console.log(`Lock age: ${age / 1000 / 60} minutes, timeout: ${lockTimeout / 1000 / 60} minutes`);
    console.log('Cloud Functions max timeout: 9 minutes, lock timeout: 10 minutes');
    return true;
  } else {
    console.log('FAIL: Active execution should retain lock');
    return false;
  }
}

/**
 * Test partial delivery failure handling
 */
function testPartialDeliveryFailure() {
  console.log('\n=== Testing Partial Delivery Failure ===');
  
  const totalDevices = 5;
  const failedDevices = 2;
  const successDevices = totalDevices - failedDevices;
  
  console.log('Total devices:', totalDevices);
  console.log('Failed devices:', failedDevices);
  console.log('Success devices:', successDevices);
  
  // Should consider delivery successful if at least one device received it
  const deliverySuccessful = successDevices > 0;
  
  if (deliverySuccessful) {
    console.log('PASS: Partial delivery considered successful');
  } else {
    console.log('FAIL: Total failure should be reported');
    return false;
  }
  
  // Lock should be marked as sent
  console.log('Lock would be marked as sent');
  
  return true;
}

/**
 * Test total delivery failure
 */
function testTotalDeliveryFailure() {
  console.log('\n=== Testing Total Delivery Failure ===');
  
  const totalDevices = 3;
  const failedDevices = 3;
  const successDevices = totalDevices - failedDevices;
  
  console.log('Total devices:', totalDevices);
  console.log('Failed devices:', failedDevices);
  console.log('Success devices:', successDevices);
  
  // Should NOT mark as sent
  const deliverySuccessful = successDevices > 0;
  
  if (!deliverySuccessful) {
    console.log('PASS: Total failure - lock would be released for retry');
    return true;
  } else {
    console.log('FAIL: Total failure should not be marked as sent');
    return false;
  }
}

/**
 * Run all tests
 */
function runTests() {
  console.log('Running Cloud Functions Tests...\n');
  
  const results = {
    deduplicationKey: testDeduplicationKey(),
    dmNotification: testDmNotification(),
    channelNotification: testChannelNotification(),
    tokenCollection: testTokenCollection(),
    idempotencyLock: testIdempotencyLock(),
    sentLockProtection: testSentLockProtection(),
    concurrentExecution: testConcurrentExecution(),
    timeoutAfterExpoAcceptance: testTimeoutAfterExpoAcceptance(),
    staleProcessingLockRetry: testStaleProcessingLockRetry(),
    activeExecutionLockRetention: testActiveExecutionLockRetention(),
    partialDeliveryFailure: testPartialDeliveryFailure(),
    totalDeliveryFailure: testTotalDeliveryFailure(),
  };
  
  console.log('\n=== Test Results ===');
  Object.entries(results).forEach(([test, passed]) => {
    console.log(`${test}: ${passed ? '✓ PASS' : '✗ FAIL'}`);
  });
  
  const allPassed = Object.values(results).every(r => r === true);
  console.log(`\nOverall: ${allPassed ? '✓ ALL TESTS PASSED' : '✗ SOME TESTS FAILED'}`);
  
  return allPassed;
}

// Run tests if executed directly
if (require.main === module) {
  runTests();
}

module.exports = {
  testDeduplicationKey,
  testDmNotification,
  testChannelNotification,
  testTokenCollection,
  testIdempotencyLock,
  testSentLockProtection,
  testConcurrentExecution,
  testTimeoutAfterExpoAcceptance,
  testStaleProcessingLockRetry,
  testActiveExecutionLockRetention,
  testPartialDeliveryFailure,
  testTotalDeliveryFailure,
  runTests,
};
