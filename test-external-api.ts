import { NestFactory } from '@nestjs/core';
import { AppModule } from './src/app.module';
import { ExternalApiService } from './src/external_api/services/external_api.service';

async function testExternalApi() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const externalApiService = app.get(ExternalApiService);

  console.log('🚀 Testing External API Service with Prism Mock...\n');

  try {
    // Test 1: Get all lists
    console.log('📋 Test 1: Fetching all todo lists...');
    const lists = await externalApiService.getAllTodoLists();
    console.log(`✅ Found ${lists.length} lists`);
    console.log(`   First list: ${lists[0]?.name} (ID: ${lists[0]?.id})\n`);

    // Test 2: Get specific list
    console.log('📋 Test 2: Fetching specific list...');
    const list = await externalApiService.getTodoList('1');
    console.log(`✅ Retrieved list: ${list.name}`);
    console.log(`   Items: ${list.items.length}\n`);

    // Test 3: Create new list
    console.log('📋 Test 3: Creating new list...');
    const newList = await externalApiService.createTodoList({
      source_id: 'test-source-123',
      name: 'Test List from NestJS',
      items: [
        {
          source_id: 'test-item-1',
          description: 'Test item 1',
          completed: false,
        },
      ],
    });
    console.log(`✅ Created list: ${newList.name} (ID: ${newList.id})\n`);

    // Test 4: Update list
    console.log('📋 Test 4: Updating list...');
    const updatedList = await externalApiService.updateTodoList('1', {
      name: 'Updated Shopping List',
    });
    console.log(`✅ Updated list: ${updatedList.name}\n`);

    // Test 5: Update item
    console.log('�� Test 5: Updating item...');
    const updatedItem = await externalApiService.updateTodoItem('1', '1', {
      description: 'Buy organic milk',
      completed: true,
    });
    console.log(`✅ Updated item: ${updatedItem.description}`);
    console.log(`   Completed: ${updatedItem.completed}\n`);

    console.log('✨ All tests passed successfully!');
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.response) {
      console.error('   Status:', error.response.status);
      console.error('   Data:', error.response.data);
    }
  } finally {
    await app.close();
  }
}

testExternalApi();
